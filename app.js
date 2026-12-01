let apiKey = localStorage.getItem('omnimind_key') || '';
const MODEL_NAME = 'gemini-3.6-flash';
let chatHistory = JSON.parse(localStorage.getItem('omnimind_history')) || [];
let attachedFile = null;
let currentAgentMode = 'auto';

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('apiKeyInput').value = apiKey;
    renderHistory();
});

function openSettings() { document.getElementById('settingsModal').classList.remove('hidden'); }
function closeSettings() { document.getElementById('settingsModal').classList.add('hidden'); }

function saveSettings() {
    apiKey = document.getElementById('apiKeyInput').value.trim();
    localStorage.setItem('omnimind_key', apiKey);
    closeSettings();
}

// Gestion des modes d'agents
function setAgentMode(mode, btnElement) {
    currentAgentMode = mode;
    document.querySelectorAll('.agent-badge').forEach(b => {
        b.classList.remove('text-emerald-400', 'border-emerald-500/40', 'bg-emerald-950/30');
        b.classList.add('text-gray-400', 'border-cyber');
    });
    btnElement.classList.remove('text-gray-400', 'border-cyber');
    btnElement.classList.add('text-emerald-400', 'border-emerald-500/40', 'bg-emerald-950/30');
}

const textarea = document.getElementById('userInput');
textarea.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 128) + 'px';
});

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        attachedFile = {
            name: file.name,
            type: file.type || 'text/plain',
            data: e.target.result.split(',')[1]
        };
        document.getElementById('fileNameDisplay').textContent = file.name;
        document.getElementById('filePreview').classList.remove('hidden');
    };
    reader.readAsDataURL(file);
}

function removeAttachment() {
    attachedFile = null;
    document.getElementById('fileInput').value = '';
    document.getElementById('filePreview').classList.add('hidden');
}

function renderHistory() {
    const container = document.getElementById('chatContainer');
    container.innerHTML = '';

    if (chatHistory.length === 0) {
        appendMessageToDOM(
            "Système **OmniMind-X** opérationnel. Sélectionne ton agent spécialisé en haut et soumets ta tâche de niveau ingénieur.",
            'ai',
            null,
            false
        );
        return;
    }

    chatHistory.forEach((msg, index) => {
        appendMessageToDOM(msg.text, msg.sender, msg.fileName, true, index);
    });
}

function clearChat() {
    if (confirm('Effacer l’historique de la session ?')) {
        chatHistory = [];
        localStorage.removeItem('omnimind_history');
        renderHistory();
    }
}

async function sendPrompt() {
    const prompt = textarea.value.trim();
    if (!prompt && !attachedFile) return;

    if (!apiKey) {
        alert('Configure ta clé API Gemini dans les paramètres.');
        openSettings();
        return;
    }

    const currentFile = attachedFile;
    const fileName = currentFile ? currentFile.name : null;

    chatHistory.push({ sender: 'user', text: prompt, fileName: fileName });
    saveHistory();
    appendMessageToDOM(prompt, 'user', fileName, false);

    textarea.value = '';
    textarea.style.height = 'auto';
    removeAttachment();

    const loadingId = showLoading();

    try {
        let systemInstruction = `Tu es OmniMind-X, une superintelligence artificielle de pointe.`;
        if (currentAgentMode === 'coder') {
            systemInstruction += ` Mode actif : AGENT CODE MASTER. Fournis du code propre, modulaire, optimisé pour les PWA mobiles, et indique les noms des fichiers (**index.html**, **style.css**, **app.js**) au-dessus des blocs de code.`;
        } else if (currentAgentMode === 'architect') {
            systemInstruction += ` Mode actif : ARCHITECTE 3D / SYSTÈME. Conçois des structures logicielles robustes, des algorithmes haute performance et des architectures Three.js/WebGL.`;
        } else if (currentAgentMode === 'debug') {
            systemInstruction += ` Mode actif : DEBUG & FIX. Analyse les erreurs, détecte les bugs et propose des corrections immédiates et propres.`;
        } else {
            systemInstruction += ` Mode actif : MULTI-AGENTS UNIFIÉ. Combine l'expertise technique, la logique et la créativité pour résoudre la requête avec une précision de niveau ingénieur senior.`;
        }

        const recentHistory = chatHistory.slice(-6).map(item => ({
            role: item.sender === 'user' ? 'user' : 'model',
            parts: [{ text: item.text }]
        }));

        if (currentFile) {
            recentHistory[recentHistory.length - 1].parts.push({
                inline_data: {
                    mime_type: currentFile.type,
                    data: currentFile.data
                }
            });
        }

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                system_instruction: { parts: [{ text: systemInstruction }] },
                contents: recentHistory
            })
        });

        const data = await response.json();
        removeLoading(loadingId);

        if (data.candidates && data.candidates[0].content) {
            const aiResponse = data.candidates[0].content.parts[0].text;
            const msgIndex = chatHistory.length;
            chatHistory.push({ sender: 'ai', text: aiResponse, fileName: null });
            saveHistory();
            appendMessageToDOM(aiResponse, 'ai', null, true, msgIndex);
        } else {
            throw new Error(data.error?.message || 'Réponse vide du modèle.');
        }

    } catch (error) {
        removeLoading(loadingId);
        appendMessageToDOM(`**Erreur Système :** ${error.message}`, 'ai', null, false);
    }
}

function saveHistory() {
    localStorage.setItem('omnimind_history', JSON.stringify(chatHistory));
}

function appendMessageToDOM(text, sender, fileName, allowZip, msgIndex = null) {
    const container = document.getElementById('chatContainer');
    const isUser = sender === 'user';
    const hasCode = !isUser && text.includes('```');

    const div = document.createElement('div');
    div.className = `flex items-start space-x-3 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`;

    const fileBadge = fileName ? `<div class="text-xs text-emerald-400 mb-1 font-mono"><i class="fa-solid fa-file"></i> ${fileName}</div>` : '';

    // Boutons d'action pour l'IA (ZIP + Voix)
    let actionButtons = '';
    if (!isUser && msgIndex !== null) {
        const zipBtn = hasCode && allowZip ? `
            <button onclick="downloadCodeAsZip(${msgIndex})" class="text-xs bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-3 py-1.5 rounded-lg flex items-center gap-2 transition">
               <i class="fa-solid fa-file-zipper"></i> ZIP
            </button>` : '';

        const voiceBtn = `
            <button onclick="speakText(${msgIndex})" class="text-xs bg-cyber border border-cyber hover:text-emerald-400 text-gray-300 px-3 py-1.5 rounded-lg flex items-center gap-2 transition" title="Écouter la réponse">
               <i class="fa-solid fa-volume-high"></i> Écouter
            </button>`;

        actionButtons = `<div class="mt-3 pt-2 border-t border-cyber flex justify-end gap-2">${voiceBtn} ${zipBtn}</div>`;
    }

    div.innerHTML = `
        <div class="w-8 h-8 rounded-lg ${isUser ? 'bg-[#1e2923] text-white' : 'bg-emerald-500 text-black'} font-bold flex items-center justify-center shrink-0 text-xs">
            ${isUser ? 'MOI' : 'OX'}
        </div>
        <div class="glass p-4 rounded-2xl max-w-[85%] text-sm space-y-2 ${isUser ? 'border-emerald-500/30' : ''}">
            ${fileBadge}
            <div class="text-gray-200 leading-relaxed overflow-x-auto">${formatMarkdown(text)}</div>
            ${actionButtons}
        </div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

// Synthèse vocale (Text-to-Speech natif du smartphone)
function speakText(msgIndex) {
    const msg = chatHistory[msgIndex];
    if (!msg) return;
    
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel(); // Stop current speech
        // Nettoyer le texte markdown pour ne lire que le contenu brut
        const cleanText = msg.text.replace(/```[\s\S]*?```/g, 'Bloc de code omis.')
                                  .replace(/[*#_`]/g, '');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = 'fr-FR';
        utterance.rate = 1.0;
        window.speechSynthesis.speak(utterance);
    } else {
        alert("La synthèse vocale n'est pas supportée par ce navigateur.");
    }
}

async function downloadCodeAsZip(msgIndex) {
    const msg = chatHistory[msgIndex];
    if (!msg) return;

    const zip = new JSZip();
    const codeRegex = /```([a-zA-Z0-9]*)\n([\s\S]*?)```/g;
    let match;
    let fileCount = 0;

    while ((match = codeRegex.exec(msg.text)) !== null) {
        fileCount++;
        const lang = match[1].toLowerCase() || 'txt';
        const codeContent = match[2];

        let filename = `script_${fileCount}.${lang}`;
        if (lang === 'html' && !zip.file('index.html')) filename = 'index.html';
        else if (lang === 'css' && !zip.file('style.css')) filename = 'style.css';
        else if ((lang === 'js' || lang === 'javascript') && !zip.file('app.js')) filename = 'app.js';

        zip.file(filename, codeContent);
    }

    if (fileCount === 0) {
        alert("Aucun bloc de code détecté.");
        return;
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OmniMind_Project_${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
}

function exportFullHistory() {
    if (chatHistory.length === 0) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(chatHistory, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `OmniMind_Backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
}

function showLoading() {
    const container = document.getElementById('chatContainer');
    const id = 'loading_' + Date.now();
    const div = document.createElement('div');
    div.id = id;
    div.className = 'flex items-start space-x-3';
    div.innerHTML = `
        <div class="w-8 h-8 rounded-lg bg-emerald-500 text-black font-bold flex items-center justify-center shrink-0 text-xs">OX</div>
        <div class="glass p-4 rounded-2xl text-sm text-emerald-400 flex items-center gap-3">
            <i class="fa-solid fa-brain animate-spin"></i> 
            <span>L'agent spécialisé analyse la requête...</span>
        </div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return id;
}

function removeLoading(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function formatMarkdown(text) {
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    return escaped
        .replace(/```([a-zA-Z0-9]*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
        .replace(/\*\*(.*?)\*\*/g, '<strong class="text-white">$1</strong>')
        .replace(/\*(.*?)\*/g, '<em class="text-gray-300">$1</em>')
        .replace(/`([^`]+)`/g, '<code class="bg-black/60 px-1.5 py-0.5 rounded text-emerald-300 font-mono text-xs">$1</code>')
        .replace(/\n/g, '<br>');
}
