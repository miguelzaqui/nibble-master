/* app.js */

// 1. Data Structures & Constants
const SYSTEMS = {
    BIN: { base: 2, label: 'BIN' },
    DEC: { base: 10, label: 'DEC' },
    HEX: { base: 16, label: 'HEX' }
};

const STATS_KEY = 'nibbleMasterStats';

// 2. State
let state = {
    screen: 'home',
    duration: 60,
    timeRemaining: 60,
    score: 0,
    correct: 0,
    wrong: 0,
    timerInterval: null,

    // Current challenge
    currentNumber: 0,
    fromSystem: null,
    toSystem: null,
    challengeStartTime: 0,

    // Lock input during feedback
    inputLocked: false
};

// 3. Storage Functions
function initStats() {
    let stats = localStorage.getItem(STATS_KEY);
    if (!stats) {
        stats = {};
        for (let i = 0; i < 16; i++) {
            stats[i] = { aciertos: 0, fallos: 0, tiempoPromedio: 0, totalIntentos: 0 };
        }
        saveStats(stats);
    }
    return JSON.parse(localStorage.getItem(STATS_KEY));
}

function saveStats(statsObj) {
    localStorage.setItem(STATS_KEY, JSON.stringify(statsObj));
}

function updateStatRecord(number, isCorrect, timeSpent) {
    let stats = initStats();
    let record = stats[number];

    record.totalIntentos++;
    if (isCorrect) record.aciertos++;
    else record.fallos++;

    let cappedTime = Math.min(timeSpent, 10);
    if (record.totalIntentos === 1) {
        record.tiempoPromedio = cappedTime;
    } else {
        record.tiempoPromedio = ((record.tiempoPromedio * (record.totalIntentos - 1)) + cappedTime) / record.totalIntentos;
    }

    saveStats(stats);
}

// 4. Smart Reinforcement Algorithm
function getWeightedNextChallenge() {
    const stats = initStats();
    const BASE_WEIGHT = 10;
    const W_FALLO = 5;
    const W_TIEMPO = 2; // Every second adds weight
    const W_ACIERTO = -2; // Deduct weight for mastery

    let weights = [];
    let totalWeight = 0;

    for (let i = 0; i < 16; i++) {
        let s = stats[i];
        let weight = BASE_WEIGHT + (s.fallos * W_FALLO) + (s.tiempoPromedio * W_TIEMPO) + (s.aciertos * W_ACIERTO);
        weight = Math.max(1, weight); // never go sub-zero

        // Anti-repetition bias
        if (i === state.currentNumber) {
            weight *= 0.1;
        }

        weights.push({ number: i, weight: weight });
        totalWeight += weight;
    }

    let randomVal = Math.random() * totalWeight;
    let accumulated = 0;

    for (let i = 0; i < 16; i++) {
        accumulated += weights[i].weight;
        if (randomVal <= accumulated) {
            return weights[i].number;
        }
    }
    return 0; // Fallback
}

// 5. Game Logic
function generateChallenge() {
    state.currentNumber = getWeightedNextChallenge();
    state.challengeStartTime = Date.now();

    const sysKeys = Object.keys(SYSTEMS);
    let fromIdx = Math.floor(Math.random() * sysKeys.length);
    let toIdx;
    do {
        toIdx = Math.floor(Math.random() * sysKeys.length);
    } while (toIdx === fromIdx);

    state.fromSystem = SYSTEMS[sysKeys[fromIdx]];
    state.toSystem = SYSTEMS[sysKeys[toIdx]];

    let displayValue = state.currentNumber.toString(state.fromSystem.base).toUpperCase();
    if (state.fromSystem.label === 'BIN') displayValue = displayValue.padStart(4, '0');

    document.getElementById('source-system').innerText = state.fromSystem.label;
    document.getElementById('target-system').innerText = state.toSystem.label;
    document.getElementById('challenge-value').innerText = displayValue;

    const input = document.getElementById('answer-input');
    input.value = '';
    input.focus();
}

function formatExpectedAnswer() {
    let expected = state.currentNumber.toString(state.toSystem.base).toUpperCase();
    if (state.toSystem.label === 'BIN') expected = expected.padStart(4, '0');
    return expected;
}

function checkAnswer() {
    if (state.inputLocked) return;

    const inputEl = document.getElementById('answer-input');
    let userAnswer = inputEl.value.trim().toUpperCase();

    if (!userAnswer) return;

    // Normalize input (e.g., if user inputs 0b1010 for bin or 0xA for hex, we strip common prefixes if they accidentally type them, though it's not requested, it's good UX. We will just ensure our matching is exact for now or clean simple zero padding)
    if (state.toSystem.label === 'BIN') {
        // allow user to not zero pad if they want
        if (userAnswer.length < 4 && !isNaN(parseInt(userAnswer, 2))) {
            userAnswer = userAnswer.padStart(4, '0');
        }
    }

    const expectedAnswer = formatExpectedAnswer();
    const isCorrect = userAnswer === expectedAnswer;

    const timeSpent = (Date.now() - state.challengeStartTime) / 1000;
    updateStatRecord(state.currentNumber, isCorrect, timeSpent);

    state.inputLocked = true;
    inputEl.disabled = true;

    const feedbackOverlay = document.getElementById('feedback-overlay');
    const feedbackText = document.getElementById('feedback-text');

    if (isCorrect) {
        state.score += 10;
        state.correct++;
        // Speed bonus
        if (timeSpent <= 2.5) state.score += 5;

        document.getElementById('score-display').innerText = state.score;
        inputEl.classList.add('input-correct');

        // Show correct briefly via overlay too for impact
        feedbackText.innerText = '¡BIEN!';
        feedbackOverlay.classList.remove('feedback-show-wrong');
        feedbackOverlay.classList.add('feedback-show-correct');

        setTimeout(() => {
            inputEl.classList.remove('input-correct');
            feedbackOverlay.classList.remove('feedback-show-correct');
            state.inputLocked = false;
            inputEl.disabled = false;
            generateChallenge();
        }, 300); // Super fast turnaround for getting it right

    } else {
        state.wrong++;
        inputEl.classList.add('input-shake');

        // Flash correct answer
        feedbackText.innerText = expectedAnswer;
        feedbackOverlay.classList.remove('feedback-show-correct');
        feedbackOverlay.classList.add('feedback-show-wrong');

        setTimeout(() => {
            inputEl.classList.remove('input-shake');
            feedbackOverlay.classList.remove('feedback-show-wrong');
            state.inputLocked = false;
            inputEl.disabled = false;
            generateChallenge();
        }, 1500); // Penalty wait time
    }
}

function startGame() {
    const durationInput = document.getElementById('time-input');
    state.duration = parseInt(durationInput.value) || 60;
    state.timeRemaining = state.duration;
    state.score = 0;
    state.correct = 0;
    state.wrong = 0;
    state.inputLocked = false;

    document.getElementById('score-display').innerText = '0';
    document.getElementById('timer-display').innerText = state.timeRemaining;
    document.getElementById('score-display').classList.remove('text-success'); // reset any end state

    generateChallenge();
    switchScreen('game');

    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
        state.timeRemaining--;
        const timerDisplay = document.getElementById('timer-display');
        timerDisplay.innerText = state.timeRemaining;

        if (state.timeRemaining <= 10) {
            timerDisplay.classList.add('text-danger');
            timerDisplay.classList.remove('text-accent');
        } else {
            timerDisplay.classList.remove('text-danger');
            timerDisplay.classList.add('text-accent');
        }

        if (state.timeRemaining <= 0) {
            endGame();
        }
    }, 1000);
}

function endGame() {
    clearInterval(state.timerInterval);
    document.getElementById('final-score').innerText = state.score;
    document.getElementById('results-correct').innerText = state.correct;
    document.getElementById('results-wrong').innerText = state.wrong;

    switchScreen('results');
}

// 6. UI & Navigation
function switchScreen(screenName) {
    const screens = ['home', 'game', 'results', 'stats'];
    screens.forEach(s => {
        const el = document.getElementById(`screen-${s}`);
        el.classList.add('hidden');
        el.classList.remove('flex');
    });

    const target = document.getElementById(`screen-${screenName}`);
    target.classList.remove('hidden');
    target.classList.add('flex');

    if (screenName === 'stats') {
        renderStats();
    }
}

function renderStats() {
    const stats = initStats();
    let statsArray = [];
    let totalAttempts = 0;

    for (let i = 0; i < 16; i++) {
        let s = stats[i];
        totalAttempts += s.totalIntentos;
        if (s.fallos > 0) {
            statsArray.push({ number: i, ...s });
        }
    }

    document.getElementById('stats-total-games').innerText = totalAttempts;

    const listEl = document.getElementById('stats-list');
    listEl.innerHTML = '';

    if (statsArray.length === 0) {
        listEl.innerHTML = '<li class="text-slate-500 text-sm text-center py-6 italic border border-slate-700/50 rounded-lg bg-slate-800/30">Aún no hay fallos registrados.<br>¡Juega una partida!</li>';
        return;
    }

    statsArray.sort((a, b) => b.fallos - a.fallos);
    const top3 = statsArray.slice(0, 3);

    top3.forEach((item, index) => {
        const li = document.createElement('li');
        li.className = "flex items-center justify-between p-3.5 bg-slate-800/80 rounded-xl border border-slate-700/50 shadow-sm";

        const binFmt = item.number.toString(2).padStart(4, '0');
        const hexFmt = item.number.toString(16).toUpperCase();

        li.innerHTML = `
            <div class="flex items-center gap-4">
                <div class="w-10 h-10 rounded-full bg-slate-700 flex flex-col items-center justify-center font-black text-lg text-white shadow-inner border border-slate-600">
                    <span class="text-[10px] text-slate-400 leading-none -mb-1 mt-0.5">#</span>${index + 1}
                </div>
                <div class="flex flex-col">
                    <span class="font-bold text-white text-xl leading-none flex items-baseline gap-2">
                        ${item.number} <span class="text-[10px] text-slate-500 font-sans font-normal uppercase">Decimal</span>
                    </span>
                    <span class="text-[11px] text-accent font-mono mt-1.5 bg-slate-900/50 px-2 py-0.5 rounded border border-slate-700/50">${binFmt} • ${hexFmt}</span>
                </div>
            </div>
            <div class="text-right flex flex-col items-end justify-center">
                <div class="text-danger font-black text-lg leading-none">${item.fallos} <span class="text-xs font-normal">X</span></div>
                <div class="text-[10px] text-success mt-1.5 uppercase font-bold tracking-widest leading-none">${item.aciertos} ✓</div>
            </div>
        `;
        listEl.appendChild(li);
    });
}

// 7. Event Listeners Initializer
document.addEventListener('DOMContentLoaded', () => {
    initStats();

    document.getElementById('btn-start').addEventListener('click', startGame);

    document.getElementById('btn-view-stats').addEventListener('click', () => switchScreen('stats'));
    document.getElementById('btn-home-from-stats').addEventListener('click', () => switchScreen('home'));

    document.getElementById('btn-home-from-results').addEventListener('click', () => switchScreen('home'));
    document.getElementById('btn-play-again').addEventListener('click', startGame);

    const answerInput = document.getElementById('answer-input');
    answerInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            checkAnswer();
        }
    });

    // Auto-focus logic when clicking anywhere on game screen to keep flow fast
    document.getElementById('screen-game').addEventListener('click', (e) => {
        if (!state.inputLocked && e.target !== document.getElementById('btn-end-early')) {
            answerInput.focus();
        }
    });

    const clearBtn = document.getElementById('btn-clear-stats');
    let clearConfirm = false;
    clearBtn.addEventListener('click', () => {
        if (!clearConfirm) {
            clearConfirm = true;
            clearBtn.innerHTML = `
                <svg class="w-4 h-4 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
                ¿Confirmar borrado?
            `;
            clearBtn.classList.remove('text-danger', 'border-danger/30', 'hover:bg-danger/10');
            clearBtn.classList.add('bg-danger', 'text-white', 'border-danger');

            setTimeout(() => {
                if (clearConfirm) {
                    clearConfirm = false;
                    clearBtn.innerHTML = `
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                        Borrar Historial
                    `;
                    clearBtn.classList.add('text-danger', 'border-danger/30', 'hover:bg-danger/10');
                    clearBtn.classList.remove('bg-danger', 'text-white', 'border-danger');
                }
            }, 3000);
        } else {
            localStorage.removeItem(STATS_KEY);
            initStats();
            renderStats();
            clearConfirm = false;

            clearBtn.innerHTML = `
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                ¡Borrado Exitoso!
            `;
            clearBtn.classList.remove('bg-danger', 'border-danger');
            clearBtn.classList.add('bg-success', 'border-success', 'text-dark');

            setTimeout(() => {
                clearBtn.innerHTML = `
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    Borrar Historial
                `;
                clearBtn.classList.add('text-danger', 'border-danger/30', 'hover:bg-danger/10');
                clearBtn.classList.remove('bg-success', 'text-dark', 'border-success');
            }, 2000);
        }
    });
});
