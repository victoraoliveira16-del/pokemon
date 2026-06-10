// Estado global da equipe, autocomplete e biblioteca
let team = [];
let pokemonList = [];
let currentFocus = -1;

// Estado da Biblioteca
let activeGen = 'all';
let librarySearchQuery = '';
let visibleCount = 24;
const visibleIncrement = 24;

const GENS = {
    all: { start: 1, end: 1025 },
    1: { start: 1, end: 151 },
    2: { start: 152, end: 251 },
    3: { start: 252, end: 386 },
    4: { start: 387, end: 493 },
    5: { start: 494, end: 649 },
    6: { start: 650, end: 721 },
    7: { start: 722, end: 809 },
    8: { start: 810, end: 905 },
    9: { start: 906, end: 1025 }
};

// Sintetizador de áudio retro 8-bit usando Web Audio API
let audioCtx;

function play8BitSound(type) {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }

        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        const now = audioCtx.currentTime;

        if (type === 'click') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, now);
            osc.frequency.exponentialRampToValueAtTime(1200, now + 0.05);
            gainNode.gain.setValueAtTime(0.03, now);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
        } else if (type === 'success') {
            osc.type = 'triangle';
            const notes = [440, 554, 659, 880]; // Melodia ascendente rápida
            const duration = 0.08;
            
            notes.forEach((freq, idx) => {
                const noteTime = now + idx * duration;
                osc.frequency.setValueAtTime(freq, noteTime);
                gainNode.gain.setValueAtTime(0.06, noteTime);
                gainNode.gain.exponentialRampToValueAtTime(0.001, noteTime + duration);
            });
            
            osc.start(now);
            osc.stop(now + notes.length * duration);
        } else if (type === 'error') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.setValueAtTime(110, now + 0.1);
            gainNode.gain.setValueAtTime(0.06, now);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now);
            osc.stop(now + 0.25);
        } else if (type === 'release') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, now);
            osc.frequency.exponentialRampToValueAtTime(150, now + 0.15);
            gainNode.gain.setValueAtTime(0.05, now);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        }
    } catch (e) {
        console.warn('Web Audio API não suportada ou bloqueada pelo navegador:', e);
    }
}

// Carregar equipe do localStorage ao iniciar
try {
    const savedTeam = localStorage.getItem('pokedex_team');
    if (savedTeam) {
        team = JSON.parse(savedTeam);
    }
} catch (e) {
    console.error('Erro ao carregar equipe do localStorage:', e);
}

// Elementos do DOM
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const counterText = document.getElementById('counterText');
const teamGrid = document.getElementById('teamGrid');
const feedback = document.getElementById('feedback');
const autocompleteList = document.getElementById('autocomplete-list');

// Elementos da Biblioteca
const libraryGrid = document.getElementById('libraryGrid');
const librarySearch = document.getElementById('librarySearch');
const loadMoreBtn = document.getElementById('loadMoreBtn');
const filtersContainer = document.getElementById('filtersContainer');

// Slots de equipe na barra superior
const slotElements = [
    document.getElementById('s1'),
    document.getElementById('s2'),
    document.getElementById('s3'),
    document.getElementById('s4'),
    document.getElementById('s5')
];

// Inicialização
function init() {
    renderTeam();
    renderLibrary(); // Render inicial (mostra carregando)

    // Carregar a lista de pokémons em segundo plano para o autocomplete e biblioteca
    loadPokemonList();

    // Eventos de busca direta com som
    searchBtn.addEventListener('click', () => {
        play8BitSound('click');
        capturePokemon();
    });
    
    // Eventos do autocomplete
    searchInput.addEventListener('input', handleAutocompleteInput);
    searchInput.addEventListener('keydown', handleAutocompleteKeydown);

    // Eventos da Biblioteca com som
    filtersContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        
        play8BitSound('click');
        filtersContainer.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        activeGen = btn.dataset.gen;
        visibleCount = visibleIncrement;
        renderLibrary();
    });

    librarySearch.addEventListener('input', () => {
        librarySearchQuery = librarySearch.value.trim().toLowerCase();
        visibleCount = visibleIncrement;
        renderLibrary();
    });

    loadMoreBtn.addEventListener('click', () => {
        play8BitSound('click');
        visibleCount += visibleIncrement;
        renderLibrary();
    });

    // Fechar sugestões ao clicar fora do campo de busca
    document.addEventListener('click', (e) => {
        closeAllLists(e.target);
    });
}

// Carregar lista básica de Pokémons da PokéAPI para autocomplete e biblioteca
async function loadPokemonList() {
    try {
        // Busca os primeiros 1025 Pokémons (Gerações 1 a 9)
        const response = await fetch('https://pokeapi.co/api/v2/pokemon?limit=1025');
        if (!response.ok) throw new Error('Não foi possível obter a lista de Pokémons.');
        const data = await response.json();
        
        pokemonList = data.results.map(p => {
            // Extrai o ID oficial a partir da URL do endpoint do Pokémon
            const urlParts = p.url.split('/').filter(Boolean);
            const id = urlParts[urlParts.length - 1];
            return {
                name: p.name,
                id: id,
                // Usando a imagem pixelada miniatura padrão
                spriteUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`
            };
        });
        
        // Renderizar a biblioteca agora que temos os dados
        renderLibrary();
    } catch (e) {
        console.error('Erro ao pré-carregar lista de autocomplete:', e);
        libraryGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--red); font-family: \'Press Start 2P\', monospace; font-size: 8px; padding: 20px;">Falha ao carregar a biblioteca. Verifique sua conexão.</div>';
    }
}

// Trata a digitação no input para exibir o autocomplete
function handleAutocompleteInput() {
    closeAllLists();
    const val = searchInput.value.trim().toLowerCase();
    if (!val) return;

    currentFocus = -1;

    // Filtragem prioritária: inicia com... depois que contém...
    const startsWithMatch = [];
    const containsMatch = [];

    pokemonList.forEach(p => {
        if (p.name.startsWith(val)) {
            startsWithMatch.push(p);
        } else if (p.name.includes(val)) {
            containsMatch.push(p);
        }
    });

    // Combina os resultados e limita a no máximo 6 itens para não poluir o layout
    const matches = [...startsWithMatch, ...containsMatch].slice(0, 6);

    matches.forEach(p => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        const formattedId = String(p.id).padStart(3, '0');

        item.innerHTML = `
            <div class="autocomplete-img-wrap">
                <img class="autocomplete-img" src="${p.spriteUrl}" alt="${p.name}" onerror="this.style.display='none'" />
            </div>
            <span class="autocomplete-name">${p.name}</span>
            <span class="autocomplete-id">#${formattedId}</span>
        `;

        // Ao clicar em uma sugestão, preenche o campo e captura diretamente
        item.addEventListener('click', () => {
            play8BitSound('click');
            searchInput.value = p.name;
            closeAllLists();
            capturePokemon();
        });

        autocompleteList.appendChild(item);
    });
}

// Trata a navegação por teclado no autocomplete
function handleAutocompleteKeydown(e) {
    let items = [];
    if (autocompleteList) {
        items = autocompleteList.getElementsByClassName('autocomplete-item');
    }

    if (e.key === 'ArrowDown') {
        e.preventDefault(); // impede que a tecla mova o cursor de texto
        currentFocus++;
        addActive(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        currentFocus--;
        addActive(items);
    } else if (e.key === 'Enter') {
        if (currentFocus > -1 && items[currentFocus]) {
            e.preventDefault(); // impede envio do formulário padrão
            items[currentFocus].click();
        } else {
            // Se não houver foco ativo no autocomplete, executa a captura normal
            capturePokemon();
        }
    } else if (e.key === 'Escape') {
        closeAllLists();
    }
}

// Destaca visualmente a linha selecionada pelo teclado
function addActive(items) {
    if (!items || items.length === 0) return;
    removeActive(items);
    
    if (currentFocus >= items.length) currentFocus = 0;
    if (currentFocus < 0) currentFocus = items.length - 1;
    
    items[currentFocus].classList.add('active');
    items[currentFocus].scrollIntoView({ block: 'nearest' });
}

// Remove o destaque de todas as linhas de sugestão
function removeActive(items) {
    for (let i = 0; i < items.length; i++) {
        items[i].classList.remove('active');
    }
}

// Fecha todas as listas suspensas do autocomplete
function closeAllLists(elmnt) {
    const x = document.getElementsByClassName("autocomplete-items");
    for (let i = 0; i < x.length; i++) {
        if (elmnt !== x[i] && elmnt !== searchInput) {
            x[i].innerHTML = "";
        }
    }
}

// Exibir feedback temporário ou persistente
function showFeedback(message, type = 'info') {
    if (type === 'loading') {
        feedback.innerHTML = `<div class="loader"></div><span class="ok" style="color: var(--gray)">Buscando Pokémon...</span>`;
    } else if (type === 'success') {
        feedback.innerHTML = `<span class="ok">${message}</span>`;
        // Limpar feedback após 3 segundos
        setTimeout(() => {
            if (feedback.querySelector('.ok') && feedback.textContent === message) {
                feedback.innerHTML = '';
            }
        }, 3000);
    } else if (type === 'error') {
        feedback.innerHTML = `<span class="err">${message}</span>`;
        // Limpar erro após 4 segundos
        setTimeout(() => {
            if (feedback.querySelector('.err') && feedback.textContent === message) {
                feedback.innerHTML = '';
            }
        }, 4000);
    } else {
        feedback.innerHTML = `<span>${message}</span>`;
    }
}

// Buscar Pokémon na API
async function capturePokemon() {
    // Fecha a lista suspensa ao tentar capturar
    closeAllLists();

    const query = searchInput.value.trim().toLowerCase();
    if (!query) return;

    // Regra 1: Limite da equipe
    if (team.length >= 5) {
        play8BitSound('error');
        showFeedback('equipe cheia! remova um pokémon antes.', 'error');
        return;
    }

    // Regra 2: Evitar duplicados locais
    const isDuplicateLocal = team.some(p => p.name.toLowerCase() === query || String(p.id) === query);
    if (isDuplicateLocal) {
        play8BitSound('error');
        showFeedback('este pokémon já está na sua equipe!', 'error');
        return;
    }

    showFeedback('', 'loading');

    try {
        const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${query}`);
        if (!response.ok) {
            throw new Error('pokémon não encontrado');
        }
        const data = await response.json();

        // Verificar novamente duplicados por ID real retornado pela API
        const isDuplicateReal = team.some(p => p.id === data.id);
        if (isDuplicateReal) {
            play8BitSound('error');
            showFeedback('este pokémon já está na sua equipe!', 'error');
            return;
        }

        // Mapear arte padrão e shiny oficial
        const spriteDefault = data.sprites.other['official-artwork'].front_default || data.sprites.front_default;
        const spriteShiny = data.sprites.other['official-artwork'].front_shiny || data.sprites.front_shiny || spriteDefault;

        // Extrair dados relevantes
        const pokemon = {
            id: data.id,
            name: data.name,
            spriteDefault: spriteDefault,
            spriteShiny: spriteShiny,
            sprite: spriteDefault, // fallback para compatibilidade
            isShiny: false,
            hue: 0,
            types: data.types.map(t => t.type.name),
            stats: {
                hp: data.stats.find(s => s.stat.name === 'hp')?.base_stat || 0,
                atk: data.stats.find(s => s.stat.name === 'attack')?.base_stat || 0,
                def: data.stats.find(s => s.stat.name === 'defense')?.base_stat || 0,
                spd: data.stats.find(s => s.stat.name === 'speed')?.base_stat || 0
            }
        };

        // Adicionar à equipe
        team.push(pokemon);
        localStorage.setItem('pokedex_team', JSON.stringify(team));

        // Feedback positivo com som retro triunfal
        play8BitSound('success');
        showFeedback(`${pokemon.name.toUpperCase()} CAPTURADO!`, 'success');
        
        // Limpar input
        searchInput.value = '';
        
        // Atualizar interface
        renderTeam();

    } catch (error) {
        console.error(error);
        play8BitSound('error');
        showFeedback('erro: pokémon não encontrado!', 'error');
    }
}

// Remover Pokémon da equipe
function removePokemon(id) {
    team = team.filter(p => p.id !== id);
    localStorage.setItem('pokedex_team', JSON.stringify(team));
    renderTeam();
    play8BitSound('release');
    showFeedback('pokémon libertado com sucesso.', 'success');
}

// Renderizar a equipe inteira no DOM
function renderTeam() {
    // 1. Atualizar contador
    counterText.textContent = `equipe: ${team.length} / 5`;

    // 2. Atualizar slots circulares na barra
    slotElements.forEach((slot, index) => {
        if (slot) {
            if (index < team.length) {
                slot.classList.add('filled');
            } else {
                slot.classList.remove('filled');
            }
        }
    });

    // 3. Atualizar a grade de Pokémons
    if (team.length === 0) {
        teamGrid.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">⬤</div>
                <div class="empty-text">sua equipe está vazia<br>capture seu primeiro pokémon!</div>
            </div>
        `;
    } else {
        teamGrid.innerHTML = '';

        team.forEach(pokemon => {
            // Suporte para retrocompatibilidade de pokémons salvos antes da customização
            const spriteDefault = pokemon.spriteDefault || pokemon.sprite;
            const spriteShiny = pokemon.spriteShiny || spriteDefault;
            const currentSprite = pokemon.isShiny ? spriteShiny : spriteDefault;
            const currentHue = pokemon.hue || 0;

            const primaryType = pokemon.types[0] || 'normal';
            const formattedId = String(pokemon.id).padStart(3, '0');
            
            // Criar o card do pokémon
            const card = document.createElement('div');
            card.className = 'poke-card';
            card.setAttribute('data-type', primaryType);
            if (pokemon.isShiny) {
                card.setAttribute('data-shiny', 'true');
            }

            // Badges de tipo
            const typeBadges = pokemon.types.map(t => 
                `<span class="type-badge tb-${t}">${t}</span>`
            ).join('');

            // Determinar o filtro de imagem (se hue > 0, colorir de forma absoluta)
            let imageFilter = `drop-shadow(0 2px 8px rgba(0, 0, 0, 0.5))`;
            if (currentHue > 0) {
                imageFilter = `sepia(1) saturate(3.5) hue-rotate(${currentHue}deg) ${imageFilter}`;
            }

            // Montar estrutura interna
            card.innerHTML = `
                <button class="remove-btn" title="Libertar Pokémon">×</button>
                <div class="poke-id">
                    #${formattedId}
                    ${pokemon.isShiny ? '<span class="shiny-badge">★ SHINY</span>' : ''}
                </div>
                <div class="poke-img-wrap">
                    <img class="poke-img" src="${currentSprite}" alt="${pokemon.name}" style="filter: ${imageFilter};" />
                </div>
                <div class="poke-name">${pokemon.name}</div>
                <div class="types">
                    ${typeBadges}
                </div>
                
                <!-- Controles de Customização de Cores -->
                <div class="poke-customize">
                    <button class="shiny-btn ${pokemon.isShiny ? 'active' : ''}" title="Alternar Shiny">✨ SHINY</button>
                    <div class="hue-control">
                        <span>PALETA:</span>
                        <input type="range" class="hue-slider" min="0" max="360" value="${currentHue}" />
                    </div>
                </div>

                <div class="stats">
                    ${renderStatRow('HP', pokemon.stats.hp, '#FF5959')}
                    ${renderStatRow('ATK', pokemon.stats.atk, '#F08030')}
                    ${renderStatRow('DEF', pokemon.stats.def, '#F8D030')}
                    ${renderStatRow('SPD', pokemon.stats.spd, '#6890F0')}
                </div>
            `;

            // Evento do botão Shiny
            const shinyBtn = card.querySelector('.shiny-btn');
            shinyBtn.addEventListener('click', () => {
                play8BitSound('click');
                pokemon.isShiny = !pokemon.isShiny;
                localStorage.setItem('pokedex_team', JSON.stringify(team));
                renderTeam();
            });

            // Evento do controle de matiz (slider)
            const hueSlider = card.querySelector('.hue-slider');
            const imgElement = card.querySelector('.poke-img');
            
            // Atualização rápida durante o arrastar
            hueSlider.addEventListener('input', (e) => {
                const val = Number(e.target.value);
                pokemon.hue = val;
                
                let activeFilter = `drop-shadow(0 2px 8px rgba(0, 0, 0, 0.5))`;
                if (val > 0) {
                    activeFilter = `sepia(1) saturate(3.5) hue-rotate(${val}deg) ${activeFilter}`;
                }
                imgElement.style.filter = activeFilter;
            });

            // Persiste no localStorage após soltar o slider
            hueSlider.addEventListener('change', () => {
                localStorage.setItem('pokedex_team', JSON.stringify(team));
            });

            // Evento de clique para o botão de remoção
            const removeBtn = card.querySelector('.remove-btn');
            removeBtn.addEventListener('click', () => removePokemon(pokemon.id));

            teamGrid.appendChild(card);
        });
    }

    // Sincronizar estados dos botões da biblioteca
    renderLibrary();
}

// Renderizar a Biblioteca Pokémon com paginação e filtros
function renderLibrary() {
    if (!libraryGrid) return;

    if (pokemonList.length === 0) {
        libraryGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--gray); font-family: \'Press Start 2P\', monospace; font-size: 8px; padding: 40px;">Carregando pokédex...</div>';
        loadMoreBtn.style.display = 'none';
        return;
    }

    const range = GENS[activeGen];
    const filtered = pokemonList.filter(p => {
        const idNum = Number(p.id);
        const matchesGen = idNum >= range.start && idNum <= range.end;
        const matchesSearch = p.name.includes(librarySearchQuery) || String(p.id) === librarySearchQuery;
        return matchesGen && matchesSearch;
    });

    if (filtered.length === 0) {
        libraryGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--gray); font-family: \'Press Start 2P\', monospace; font-size: 8px; padding: 40px;">Nenhum pokémon encontrado</div>';
        loadMoreBtn.style.display = 'none';
        return;
    }

    libraryGrid.innerHTML = '';
    
    const sliceToRender = filtered.slice(0, visibleCount);

    sliceToRender.forEach(p => {
        const card = document.createElement('div');
        card.className = 'lib-card';
        const formattedId = String(p.id).padStart(3, '0');
        
        // Verifica se o pokémon já está na equipe do usuário
        const isInTeam = team.some(member => member.id === Number(p.id));

        card.innerHTML = `
            <span class="lib-id">#${formattedId}</span>
            <div class="lib-img-wrap">
                <img class="lib-img" src="${p.spriteUrl}" alt="${p.name}" onerror="this.style.display='none'" />
            </div>
            <span class="lib-name">${p.name}</span>
            <button class="lib-btn" ${isInTeam ? 'disabled' : ''}>
                ${isInTeam ? 'na equipe' : 'capturar'}
            </button>
        `;

        // Botão para capturar da biblioteca
        const btn = card.querySelector('.lib-btn');
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // impede focar no input principal
            play8BitSound('click');
            captureFromLibrary(p.name);
        });

        // Clicar no card preenche a barra de busca e foca nela
        card.addEventListener('click', () => {
            play8BitSound('click');
            searchInput.value = p.name;
            searchInput.focus();
            handleAutocompleteInput();
        });

        libraryGrid.appendChild(card);
    });

    // Controlar exibição do botão "Carregar Mais"
    if (visibleCount >= filtered.length) {
        loadMoreBtn.style.display = 'none';
    } else {
        loadMoreBtn.style.display = 'block';
    }
}

// Auxiliar para disparar captura a partir de um clique na biblioteca
async function captureFromLibrary(name) {
    searchInput.value = name;
    await capturePokemon();
}

// Auxiliar para renderizar linha de status
function renderStatRow(label, val, color) {
    const maxVal = 150; // valor de referência para 100% de largura
    const percentage = Math.min(100, Math.round((val / maxVal) * 100));
    
    return `
        <div class="stat-row">
            <span class="stat-label">${label}</span>
            <div class="stat-bar-bg">
                <div class="stat-bar" style="width: ${percentage}%; background-color: ${color};"></div>
            </div>
            <span class="stat-val">${val}</span>
        </div>
    `;
}

// Iniciar a aplicação
document.addEventListener('DOMContentLoaded', init);