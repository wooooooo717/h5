// --- 0. 音频管理器 (兼容iOS/WeChat解锁) ---
const AudioMgr = {
    sounds: {},
    init: function() {
        const files = {
            'bgm_wind': 'assets/audio/bgm_wind.mp3',
            'bgm_room': 'assets/audio/bgm_room.mp3',
            'step': 'assets/audio/sfx_step.mp3',
            'fall': 'assets/audio/sfx_fall.mp3',
            'heartbeat': 'assets/audio/sfx_heartbeat.mp3',
            'pick': 'assets/audio/sfx_pick.mp3',
            'fire': 'assets/audio/sfx_fire.mp3',
            'unlock': 'assets/audio/sfx_unlock.mp3',
            'musicbox': 'assets/audio/sfx_musicbox.mp3',
            'slide': 'assets/audio/sfx_slide.mp3',
            'gunshot': 'assets/audio/sfx_gunshot.mp3',
            'crow': 'assets/audio/sfx_crow.mp3',
            'ticking': 'assets/audio/sfx_ticking.mp3'
        };
        for (let key in files) {
            this.sounds[key] = new Audio(files[key]);
            this.sounds[key].preload = "auto";
            this.sounds[key].onerror = () => console.warn(`Missing: ${key}`);
        }
    },
    // 关键：必须在用户点击事件中调用一次以解锁音频上下文
    unlock: function() {
        // 尝试播放一个声音并立即暂停，唤醒浏览器音频引擎
        if(this.sounds['step']) {
            let p = this.sounds['step'].play();
            if(p) {
                p.then(() => {
                    this.sounds['step'].pause();
                    this.sounds['step'].currentTime = 0;
                }).catch(()=>{});
            }
        }
    },
    play: function(key, loop = false) {
        let s = this.sounds[key]; if(!s || s.error) return;
        s.currentTime=0; s.loop=loop; s.volume=1; 
        s.play().catch(()=>{});
    },
    fadeIn: function(key, loop=true, duration=3000) {
        let s = this.sounds[key]; if(!s || s.error) return;
        s.volume=0; s.currentTime=0; s.loop=loop; s.play().catch(()=>{});
        let v=0, step=50, inc=1/(duration/step), t=setInterval(()=>{ v+=inc; if(v>=1){v=1;clearInterval(t);} s.volume=v; }, step);
    },
    stop: function(key) { if(this.sounds[key]) { this.sounds[key].pause(); this.sounds[key].currentTime=0; } },
    fadeOut: function(key, duration=1000) {
        let s = this.sounds[key]; if(!s||s.paused) return;
        let v=s.volume, step=50, dec=v/(duration/step), t=setInterval(()=>{ v-=dec; if(v<=0){v=0;s.pause();clearInterval(t);} s.volume=v; }, step);
    }
};

// --- 1. 全局配置 ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const dialogueDiv = document.getElementById('dialogue-text');
const inventoryBar = document.getElementById('inventory-bar');
const dragIcon = document.getElementById('drag-icon');
const flashLayer = document.getElementById('flash-layer');
const keypadModal = document.getElementById('keypad-modal');
const gameContainer = document.getElementById('game-container'); // 用于缩放

const STATE = {
    scene: 'intro',
    startTime: 0,
    inventory: [],
    selectedItem: null,
    isTransitioning: false,
    scale: 1, // 全局缩放比例
    flags: {
        introPhase: 0, ceilingPlayed: false,
        fireLit: false, woodReady: false, woodTaken: false,
        iceMelted: false, mantelUnlocked: false, mantelOpen: false, 
        musicOpen: false, voidPhase: 0,
        endingType: '' 
    }
};

const ASSETS = {
    'scene_snow': 'assets/images/scene_snow.png',
    'scene_ceiling': 'assets/images/scene_ceiling.png',
    'scene_room': 'assets/images/scene_room.png',
    'scene_void': 'assets/images/scene_void.png',
    'scene_oldman': 'assets/images/scene_oldman.png',
    'crow_1': 'assets/images/scene_crow_1.png',
    'crow_2': 'assets/images/scene_crow_2.png',
    'crow_3': 'assets/images/scene_crow_3.png',
    'crow_4': 'assets/images/scene_crow_4.png',
    'photo': 'assets/images/item_photo.png',
    'wood': 'assets/images/item_wood.png',
    'matches': 'assets/images/item_matches.png',
    'handle': 'assets/images/item_handle.png',
    'key': 'assets/images/item_key.png',
    'offer_gun': 'assets/images/item_gun_offer.png',
    'offer_mask': 'assets/images/item_mask_offer.png',
    'offer_watch': 'assets/images/item_watch_offer.png'
};
const images = {};
let assetsLoaded = 0;

function loadAssets(cb) {
    let keys = Object.keys(ASSETS);
    keys.forEach(k => {
        let img = new Image(); img.src = ASSETS[k];
        img.onload = () => { assetsLoaded++; if(assetsLoaded===keys.length) cb(); };
        img.onerror = () => { assetsLoaded++; if(assetsLoaded===keys.length) cb(); };
        images[k] = img;
    });
}

function drawFullBg(key) {
    if (images[key] && images[key].complete) ctx.drawImage(images[key], 0, 0, 960, 540);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0,0,960,540); }
}

function drawItemProp(key, x, y, w, h) {
    if (!images[key] || !images[key].complete) return;
    const img = images[key];
    const ratio = Math.min(w / img.width, h / img.height);
    const newW = img.width * ratio;
    const newH = img.height * ratio;
    ctx.drawImage(img, x + (w - newW)/2, y + (h - newH)/2, newW, newH);
}

function drawOffer(key, x, y, hover) {
    if (images[key] && images[key].complete) {
        let bob = Math.sin(Date.now() * 0.003) * 8; 
        let scale = hover ? 1.15 : 1.0; 
        const img = images[key];
        let maxDim = 200 * scale; 
        let ratio = Math.min(maxDim / img.width, maxDim / img.height);
        let w = img.width * ratio;
        let h = img.height * ratio;
        ctx.drawImage(img, x - w/2, y - h/2 + bob, w, h);
    } else {
        ctx.fillStyle = hover ? "#fff" : "#888";
        ctx.fillRect(x - 50, y - 50, 100, 100);
    }
}

function showDialogue(text, duration = 3000, cb) {
    dialogueDiv.innerText = text;
    dialogueDiv.classList.add('visible');
    if(window.diagTimer) clearTimeout(window.diagTimer);
    window.diagTimer = setTimeout(() => {
        dialogueDiv.classList.remove('visible');
        if(cb) setTimeout(cb, 500);
    }, duration);
}

function flashWhite() {
    flashLayer.style.transition = 'none';
    flashLayer.style.opacity = 0.5;
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            flashLayer.style.transition = 'opacity 0.5s ease-out';
            flashLayer.style.opacity = 0;
        });
    });
}

function drawEyelids(openness) { 
    if(openness >= 1) return;
    ctx.save(); ctx.fillStyle = "#000";
    const h = 540, w = 960;
    let ct = (h/2) - (openness * h * 0.9);
    let cb = (h/2) + (openness * h * 0.9);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(w,0); ctx.lineTo(w, h/2); ctx.bezierCurveTo(w/2, ct, w/2, ct, 0, h/2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0,h); ctx.lineTo(w,h); ctx.lineTo(w, h/2); ctx.bezierCurveTo(w/2, cb, w/2, cb, 0, h/2); ctx.fill();
    let grad = ctx.createRadialGradient(w/2, h/2, h*0.2*openness, w/2, h/2, h);
    grad.addColorStop(0, "transparent"); grad.addColorStop(1, "rgba(0,0,0,0.98)");
    ctx.fillStyle = grad; ctx.fillRect(0,0,w,h);
    ctx.restore();
}

function transitionTo(name) {
    if (STATE.isTransitioning) return;
    STATE.isTransitioning = true;
    STATE.scene = name;
    requestAnimationFrame(() => {
        if(Scenes[name].init) Scenes[name].init();
        STATE.isTransitioning = false;
    });
}

// --- 3. 场景逻辑 ---
const Scenes = {
    intro: {
        init: () => {
            STATE.startTime = Date.now(); STATE.flags.introPhase = 0;
            AudioMgr.play('bgm_wind', true); showDialogue("怎么突然刮大风了...", 4000);
            STATE.stepTimer = setInterval(() => { if(STATE.flags.introPhase === 0) AudioMgr.play('step'); }, 600);
        },
        draw: (dt) => {
            const WALK = 6000, FAINT = 3000; ctx.save(); ctx.translate(480, 270);
            if (dt < WALK) {
                let s = 1.0 + (dt/WALK)*0.3; let sx = Math.sin(dt*0.003)*(15*s), sy = Math.cos(dt*0.006)*10;
                ctx.scale(s, s); ctx.translate(sx, sy); if(images['scene_snow']) ctx.drawImage(images['scene_snow'], -480, -270, 960, 540);
            } else {
                if(STATE.flags.introPhase===0) { STATE.flags.introPhase=1; clearInterval(STATE.stepTimer); AudioMgr.stop('step'); AudioMgr.play('fall'); AudioMgr.fadeOut('bgm_wind', 2500); showDialogue("雪太大了....我看不清路了... (摔倒)", 2500); }
                let p = (dt-WALK)/FAINT; if(p>1)p=1; ctx.scale(1.3, 1.3); ctx.rotate(-0.25*p);
                if(images['scene_snow']) ctx.drawImage(images['scene_snow'], -480, -270, 960, 540);
                ctx.restore(); ctx.save(); ctx.fillStyle=`rgba(0,0,0,${p})`; ctx.fillRect(0,0,960,540);
                if(p>=1 && dt>WALK+FAINT+500) transitionTo('ceiling'); return;
            } ctx.restore();
        }
    },
    ceiling: {
        init: () => { STATE.startTime = Date.now(); STATE.flags.ceilingStep = 0; AudioMgr.fadeIn('bgm_room', true, 3000); AudioMgr.fadeIn('heartbeat', true, 4000); },
        draw: (dt) => {
            drawFullBg('scene_ceiling');
            let open = 0; if(dt<2000)open=0; else if(dt<2500)open=0.2; else if(dt<3000)open=0; else if(dt<4000)open=0; else if(dt<5000)open=(dt-4000)/1000*0.6; else if(dt<5500)open=0.6-(dt-5000)/500*0.2; else open=0.5+(dt-5500)/1000; if(open>1)open=1; drawEyelids(open);
            if(dt>6000) AudioMgr.fadeOut('heartbeat', 2000);
            if(dt > 7000 && STATE.flags.ceilingStep === 0) { STATE.flags.ceilingStep = 1; showDialogue("...我这是在哪？", 3000, () => { showDialogue("...头好晕...", 3000, () => { showDialogue("有人吗...", 3000, () => { transitionTo('room'); }); }); }); }
        }, click: () => { }
    },
    room: {
        init: () => { STATE.flags.roomState = 'title'; },
        draw: (dt) => {
            drawFullBg('scene_room');
            if(!hasItem('wood') && !STATE.flags.woodReady && !STATE.flags.woodTaken) drawItemProp('wood', 550, 450, 100, 70);
            if(STATE.flags.fireLit) { ctx.fillStyle = `rgba(255,${100+Math.random()*50},0,${0.5+Math.random()*0.3})`; ctx.beginPath(); ctx.arc(530, 450, 25+Math.random()*3, 0, Math.PI*2); ctx.fill(); }
            if(!STATE.flags.iceMelted) { ctx.fillStyle = "rgba(200,230,255,0.4)"; ctx.fillRect(550, 160, 200, 130); } else { ctx.save(); ctx.translate(640, 220); ctx.rotate(0.1); ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.font = "bold 36px 'Courier New'"; ctx.fillText("1972", 0, 0); ctx.restore(); }
            if (STATE.flags.roomState === 'title') { ctx.fillStyle = "rgba(0, 0, 0, 0.7)"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#fff"; ctx.font = "24px 'Courier New'"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("1966年11月16日，早晨6点35分", 480, 270); ctx.font = "16px 'Courier New'"; ctx.fillStyle = "#aaa"; ctx.fillText("(点击屏幕继续)", 480, 310); }
        },
        click: (x, y) => {
            if (STATE.flags.roomState === 'title') { STATE.flags.roomState = 'monologue'; showDialogue("1956年？今年明明是2003年", 3000, () => { showDialogue("...这件大衣...这是我哥哥的衣服...", 3000, () => { showDialogue("门是锁着的...房间内一点食物都没有...", 3000, () => { showDialogue("谁会对我做这种恶作剧，这并不好玩", 3000, () => { showDialogue("我要想办法出去", 3000, () => { STATE.flags.roomState = 'game'; }); }); }); }); }); return; }
            if (STATE.flags.roomState === 'monologue') return;
        },
        items: [
            { id: 'window', rect: [550, 160, 200, 130], action: () => { if(!STATE.flags.iceMelted) showDialogue("窗户结了厚厚的冰，看不清。"); else showDialogue("1972？看来这个人很清楚我们家的事"); } },
            { id: 'coat', rect: [80, 150, 180, 350], action: () => { if(!hasItem('matches')) { addToInv('matches'); AudioMgr.play('pick'); showDialogue("我哥自1972年跟那个女人走了之后我就再也没见过他了。"); } else showDialogue("大衣口袋空了。"); } },
            { id: 'woodpile', rect: [550, 450, 100, 70], action: () => { if(!STATE.flags.woodTaken) { addToInv('wood'); STATE.flags.woodTaken = true; AudioMgr.play('pick'); showDialogue("捡到一些干木柴。"); } } },
            { id: 'fireplace', rect: [480, 380, 130, 120], action: () => { if(STATE.flags.fireLit) { showDialogue("火焰在燃烧，很温暖。"); return; } if(STATE.selectedItem === 'wood') { removeFromInv('wood'); STATE.flags.woodReady=true; showDialogue("放入木柴。"); } else if(STATE.selectedItem === 'matches') { if(STATE.flags.woodReady) { removeFromInv('matches'); STATE.flags.fireLit=true; AudioMgr.play('fire', true); showDialogue("火生起来了。"); setTimeout(()=>{ STATE.flags.iceMelted=true; showDialogue("热气融化了窗上的冰。"); }, 2500); } else showDialogue("只有火柴点不着。"); } else showDialogue("壁炉是冷的。"); } },
            { id: 'mantel', rect: [480, 150, 100, 120], action: () => { if(STATE.flags.mantelOpen) { showDialogue("密码箱已经打开了，里面空了。"); return; } keypadModal.classList.remove('hidden'); AudioMgr.play('pick'); } },
            { id: 'musicbox', rect: [860, 270, 90, 80], action: () => { if(STATE.flags.musicOpen) showDialogue("这是我哥最喜欢的歌..."); else if(STATE.selectedItem === 'handle') { removeFromInv('handle'); STATE.flags.musicOpen=true; addToInv('key'); AudioMgr.play('musicbox', false); showDialogue("音乐响起，钥匙弹了出来。"); } else showDialogue("音乐盒坏了，缺少摇柄。"); } },
            { id: 'door', rect: [290, 150, 150, 350], action: () => { if(STATE.selectedItem === 'key') { removeFromInv('key'); AudioMgr.play('unlock'); showDialogue("门锁开了...", 1000, () => { flashLayer.style.opacity=1; setTimeout(()=>transitionTo('void'), 3000); }); } else showDialogue("门被锁着。"); } }
        ]
    },
    void: {
        init: () => {
            flashLayer.style.opacity=0; AudioMgr.stop('bgm_room'); AudioMgr.stop('fire');
            if (STATE.flags.voidPhase === 4) { STATE.startTime = Date.now() - 6000; showDialogue("再选一次... 这次要面对现实。", 3000); } 
            else { STATE.startTime = Date.now(); STATE.flags.voidPhase = 0; AudioMgr.play('step'); showDialogue("门外... 不是雪地？", 3000); setTimeout(() => { STATE.flags.voidPhase = 1; AudioMgr.play('step'); flashWhite(); }, 1500); setTimeout(() => { STATE.flags.voidPhase = 2; AudioMgr.play('step'); flashWhite(); }, 3000); setTimeout(() => { STATE.flags.voidPhase = 3; AudioMgr.play('step'); flashWhite(); }, 4500); setTimeout(() => { showDialogue("你一直在逃避那个冬天，小秓。", 4000, () => { showDialogue("你编造了一个谎言：哥哥跟女人走了。", 4000, () => { showDialogue("现在，为了离开这里，你必须做出选择。", 3000, () => { STATE.flags.voidPhase = 4; }); }); }); }, 6000); }
        },
        draw: (dt) => {
            if (STATE.flags.voidPhase === 0) drawFullBg('crow_1'); else if (STATE.flags.voidPhase === 1) drawFullBg('crow_2'); else if (STATE.flags.voidPhase === 2) drawFullBg('crow_3'); else if (STATE.flags.voidPhase >= 3) drawFullBg('crow_4');
            if (STATE.flags.voidPhase === 4) { drawOffer('offer_gun', 280, 320, 0); drawOffer('offer_mask', 480, 120, 2); drawOffer('offer_watch', 680, 320, 4); }
        },
        click: (x, y) => {
            if (STATE.flags.voidPhase !== 4) return;
            if (Math.abs(x - 280) < 90 && Math.abs(y - 320) < 90) { STATE.flags.endingType = 'gun'; AudioMgr.play('gunshot'); showDialogue("让一切... 都结束吧。", 2000, () => transitionTo('ending')); }
            else if (Math.abs(x - 480) < 90 && Math.abs(y - 120) < 90) { STATE.flags.endingType = 'mask'; AudioMgr.play('crow'); showDialogue("我选择带上面具...", 2000, () => transitionTo('ending')); }
            else if (Math.abs(x - 680) < 90 && Math.abs(y - 320) < 90) { STATE.flags.endingType = 'watch'; AudioMgr.play('ticking'); showDialogue("我要面对时间，面对真相。", 2000, () => transitionTo('ending')); }
        }
    },
    ending: {
        init: () => { flashLayer.style.opacity = 0; STATE.startTime = Date.now(); },
        draw: (dt) => {
            ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#fff"; ctx.font = "20px 'Courier New'"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            let texts = [], title = "", color = "#fff";
            if (STATE.flags.endingType === 'gun') { texts = ["一声枪响，世界归于虚无。", "痛苦消失了，但我也不复存在。", "", "轮回，再次开始。"]; title = "坏结局 1: 永恒的寂静"; color = "#d32f2f"; } 
            else if (STATE.flags.endingType === 'mask') { texts = ["带上面具，我融入了黑暗。", "没人知道我是谁，连我自己也忘了。", "", "我将永远在谎言中起舞。"]; title = "坏结局 2: 迷失自我"; color = "#aaa"; } 
            else if (STATE.flags.endingType === 'watch') { texts = ["时间开始流动。", "我想起了那场大火，和大火中哥哥推开我的手。", "'活下去，小秓。'", "", "我终于... 原谅了自己。"]; title = "真结局: 接纳与重生"; color = "#4caf50"; }
            ctx.globalAlpha = Math.min(dt / 2000, 1); texts.forEach((line, i) => { ctx.fillText(line, 480, 180 + i * 40); });
            if (dt > 4000) { ctx.globalAlpha = Math.min((dt - 4000) / 2000, 1); ctx.fillStyle = color; ctx.font = "bold 28px 'Courier New'"; ctx.fillText(title, 480, 450); ctx.fillStyle = "#fff"; ctx.font = "18px 'Courier New'"; ctx.fillText("↺ 重溯抉择", 480, 500); ctx.strokeStyle = "#666"; ctx.lineWidth = 1; ctx.strokeRect(400, 480, 160, 40); }
            ctx.globalAlpha = 1.0; 
        },
        click: (x, y) => {
            if (Date.now() - STATE.startTime > 4000) { if (x > 400 && x < 560 && y > 480 && y < 520) { STATE.flags.voidPhase = 4; transitionTo('void'); } else if (STATE.flags.endingType === 'watch') { alert("剧 终 - 感谢游玩"); location.reload(); } }
        }
    }
};

// --- 4. 辅助系统 (核心适配) ---

function fitWindow() {
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const gameW = 960;
    const gameH = 640; 
    const scale = Math.min(winW / gameW, winH / gameH);
    STATE.scale = scale;
    if(gameContainer) {
        gameContainer.style.transform = `scale(${scale})`;
    }
}

function getPointerPos(evt) {
    let rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    if (evt.touches && evt.touches.length > 0) {
        clientX = evt.touches[0].clientX;
        clientY = evt.touches[0].clientY;
    } else {
        clientX = evt.clientX;
        clientY = evt.clientY;
    }
    let scaleX = 960 / rect.width;
    let scaleY = 540 / rect.height;
    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
}

function handleStart(e) {
    if(e.target.tagName !== 'BUTTON' && e.cancelable) e.preventDefault();
    let pos = getPointerPos(e);
    let x = pos.x; 
    let y = pos.y;
    let s = Scenes[STATE.scene];
    if(s.click) s.click(x,y);
    if(STATE.scene === 'room' && STATE.flags.roomState !== 'game') return;
    if(s.items) {
        for(let i=s.items.length-1; i>=0; i--) {
            let it = s.items[i];
            if(it.id === 'woodpile' && STATE.flags.woodTaken) continue; 
            if(x>=it.rect[0] && x<=it.rect[0]+it.rect[2] && y>=it.rect[1] && y<=it.rect[1]+it.rect[3]) {
                if(it.action) it.action();
                break;
            }
        }
    }
}

function handleMove(e) {
    if(e.cancelable) e.preventDefault();
    if(STATE.selectedItem) {
        let clientX, clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        dragIcon.style.left = clientX + 'px'; 
        dragIcon.style.top = clientY + 'px'; 
    }
}

function hasItem(id) { return STATE.inventory.find(i=>i.id===id); }
function addToInv(id) { STATE.inventory.push({id, img: ASSETS[id]}); renderInv(); }
function removeFromInv(id) { 
    STATE.inventory = STATE.inventory.filter(i=>i.id!==id); 
    if(STATE.selectedItem===id) deselect(); 
    renderInv(); 
}
function selectItem(id) { STATE.selectedItem=id; dragIcon.src=ASSETS[id]; dragIcon.style.display='block'; renderInv(); }
function deselect() { STATE.selectedItem=null; dragIcon.style.display='none'; renderInv(); }

function renderInv() {
    inventoryBar.innerHTML = '';
    STATE.inventory.forEach(i => {
        let el = document.createElement('div');
        el.className = 'inv-slot '+(STATE.selectedItem===i.id?'selected':'');
        let img = document.createElement('img'); img.src=i.img; el.appendChild(img);
        el.addEventListener('touchstart', (e) => { e.stopPropagation(); STATE.selectedItem===i.id ? deselect() : selectItem(i.id); });
        el.addEventListener('mousedown', (e) => { e.stopPropagation(); STATE.selectedItem===i.id ? deselect() : selectItem(i.id); });
        el.ondblclick = (e) => { 
            e.stopPropagation(); document.getElementById('inspect-img').src=i.img; 
            let desc = "物品详情";
            if(i.id==="photo") desc = "一张旧照片。旁边的人脸被烧掉了。";
            document.getElementById('inspect-desc').innerText = desc;
            document.getElementById('inspect-modal').classList.remove('hidden'); 
        };
        inventoryBar.appendChild(el);
    });
}

function initKeypad() {
    let box = document.getElementById('keypad-buttons');
    let d = document.getElementById('keypad-display');
    let code = "";
    [1,2,3,4,5,6,7,8,9,'C',0,'OK'].forEach(k => {
        let b = document.createElement('div'); b.className='key-btn'; b.innerText=k;
        let press = () => {
            AudioMgr.play('pick');
            if(k==='C') code="";
            else if(k==='OK') {
                if(code==='1972') {
                    STATE.flags.mantelOpen=true; 
                    keypadModal.classList.add('hidden'); 
                    AudioMgr.play('unlock'); AudioMgr.play('slide');
                    addToInv('handle'); addToInv('photo');
                    showDialogue("密码正确。柜子里有摇柄和照片。");
                } else { code=""; d.innerText="ERR"; }
            } else if(code.length<4) code+=k;
            if(k!=='OK') d.innerText=code.padEnd(4,'-');
        };
        b.onclick = press;
    });
    document.getElementById('keypad-close').onclick=()=>keypadModal.classList.add('hidden');
}

function loop() {
    let dt = Date.now() - STATE.startTime;
    ctx.clearRect(0,0,960,540);
    if(Scenes[STATE.scene].draw) Scenes[STATE.scene].draw(dt);
    requestAnimationFrame(loop);
}

// 绑定事件 (电脑 + 手机)
canvas.addEventListener('mousedown', handleStart);
document.addEventListener('mousemove', handleMove);
canvas.addEventListener('touchstart', handleStart, {passive: false});
canvas.addEventListener('touchmove', handleMove, {passive: false});

window.addEventListener('resize', fitWindow);

document.getElementById('start-btn').onclick = () => {
    document.getElementById('start-screen').style.opacity=0;
    setTimeout(()=>document.getElementById('start-screen').style.display='none', 1000);
    AudioMgr.init();
    AudioMgr.unlock(); // 关键修复：点击开始时解锁音频
    initKeypad();
    fitWindow(); 
    loadAssets(() => { Scenes.intro.init(); loop(); });
};