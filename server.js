const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    allowEIO3: true
});

// Servir les fichiers statiques
app.use(express.static(__dirname));

// Page d'accueil
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Stockage des joueurs
let players = {};

// Configuration
const START_X = 60;
const START_Y = 495;
const TOTAL_CHECKPOINTS = 12;

// Skins disponibles
const skinsList = ["🐱", "🐉", "⚡", "🔥", "👻", "🤖", "🦊", "🐺", "🦄", "🐸", "🐧", "🐨"];

// Noms aléatoires pour les invités
const randomNames = ["SpeedMaster", "JumpKing", "ShadowBlade", "BlazeStorm", "FrostWolf", "ThunderBot", "NeoRunner", "ZiggyDash", "LunaJump", "AxelRush", "Crimson", "Vortex"];

function getRandomName() {
    return randomNames[Math.floor(Math.random() * randomNames.length)] + Math.floor(Math.random() * 999);
}

function getRandomSkin() {
    return skinsList[Math.floor(Math.random() * skinsList.length)];
}

// Gestionnaire de connexion
io.on('connection', (socket) => {
    console.log(`✨ Nouvelle connexion: ${socket.id}`);
    console.log(`📊 Joueurs en ligne: ${Object.keys(players).length + 1}`);
    
    // Création du joueur
    let currentPlayer = null;
    
    socket.on('join', (data) => {
        const playerName = data.name && data.name.trim() ? data.name.trim() : getRandomName();
        const playerSkin = data.skin || getRandomSkin();
        
        currentPlayer = {
            id: socket.id,
            name: playerName,
            skin: playerSkin,
            x: START_X,
            y: START_Y,
            vx: 0,
            vy: 0,
            checkpoint: 0,
            finished: false,
            finishTime: null
        };
        
        players[socket.id] = currentPlayer;
        
        console.log(`✅ ${playerName} (${playerSkin}) a rejoint la partie !`);
        console.log(`📊 Total joueurs: ${Object.keys(players).length}`);
        
        // Envoyer son ID au joueur
        socket.emit('yourId', socket.id);
        
        // Envoyer la confirmation
        socket.emit('welcome', {
            id: socket.id,
            name: playerName,
            skin: playerSkin,
            totalCheckpoints: TOTAL_CHECKPOINTS
        });
        
        // Envoyer la liste de tous les joueurs
        socket.emit('currentPlayers', Object.values(players));
        
        // Informer les autres
        socket.broadcast.emit('playerJoined', {
            id: socket.id,
            name: playerName,
            skin: playerSkin,
            x: START_X,
            y: START_Y,
            checkpoint: 0,
            finished: false
        });
        
        // Mettre à jour le compteur pour tous
        io.emit('playersCount', Object.keys(players).length);
    });
    
    // Mouvement
    socket.on('move', (data) => {
        if (players[socket.id]) {
            players[socket.id].x = data.x;
            players[socket.id].y = data.y;
            players[socket.id].checkpoint = data.checkpoint;
            
            if (data.finished && !players[socket.id].finished) {
                players[socket.id].finished = true;
                console.log(`🏆 ${players[socket.id].name} a terminé la course !`);
            }
            
            // Diffuser aux autres
            socket.broadcast.emit('playerMoved', {
                id: socket.id,
                x: data.x,
                y: data.y,
                checkpoint: data.checkpoint,
                finished: players[socket.id].finished
            });
        }
    });
    
    // Fin de course
    socket.on('finish', (data) => {
        if (players[socket.id] && !players[socket.id].finished) {
            players[socket.id].finished = true;
            players[socket.id].finishTime = data.time;
            
            console.log(`🏆 ${players[socket.id].name} a gagné en ${data.time.toFixed(2)} secondes !`);
            
            io.emit('playerFinished', {
                id: socket.id,
                name: players[socket.id].name,
                time: data.time
            });
        }
    });
    
    // Changement de skin
    socket.on('changeSkin', (data) => {
        if (players[socket.id]) {
            players[socket.id].skin = data.skin;
            console.log(`🎨 ${players[socket.id].name} a changé de skin: ${data.skin}`);
            
            io.emit('playerSkinChanged', {
                id: socket.id,
                skin: data.skin
            });
        }
    });
    
    // Changement de pseudo
    socket.on('changeName', (data) => {
        if (players[socket.id] && data.name && data.name.trim()) {
            const oldName = players[socket.id].name;
            players[socket.id].name = data.name.trim();
            console.log(`✏️ ${oldName} a changé de pseudo en ${players[socket.id].name}`);
            
            io.emit('playerNameChanged', {
                id: socket.id,
                name: players[socket.id].name
            });
        }
    });
    
    // Reset global
    socket.on('requestReset', () => {
        console.log(`🔄 Reset demandé par ${players[socket.id]?.name || socket.id}`);
        
        for (let id in players) {
            players[id].x = START_X;
            players[id].y = START_Y;
            players[id].vx = 0;
            players[id].vy = 0;
            players[id].checkpoint = 0;
            players[id].finished = false;
            players[id].finishTime = null;
        }
        
        io.emit('resetGame');
    });
    
    // Déconnexion
    socket.on('disconnect', () => {
        if (players[socket.id]) {
            const playerName = players[socket.id].name;
            console.log(`❌ ${playerName} s'est déconnecté`);
            delete players[socket.id];
            io.emit('playerLeft', socket.id);
            io.emit('playersCount', Object.keys(players).length);
            console.log(`📊 Joueurs restants: ${Object.keys(players).length}`);
        }
    });
});

// Stats périodiques
setInterval(() => {
    const count = Object.keys(players).length;
    if (count > 0) {
        const finished = Object.values(players).filter(p => p.finished).length;
        console.log(`📊 Stats: ${count} joueurs connectés, ${finished} ont terminé`);
    }
}, 60000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`
    ╔═══════════════════════════════════════════════════════════════╗
    ║                                                               ║
    ║        🎮 SERVEUR OBBY MULTIJOUEUR - VRAI MULTI 🎮           ║
    ║                                                               ║
    ╠═══════════════════════════════════════════════════════════════╣
    ║                                                               ║
    ║     🌐 Adresse: http://localhost:${PORT}                        ║
    ║                                                               ║
    ║     📋 Infos:                                                ║
    ║        • 12 checkpoints                                      ║
    ║        • Vrais joueurs (pas de bots)                         ║
    ║        • Skins personnalisables                              ║
    ║        • Système de push                                     ║
    ║                                                               ║
    ║     👥 En attente de connexions...                            ║
    ║                                                               ║
    ╚═══════════════════════════════════════════════════════════════╝
    `);
});