class WordBuilderGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 800;
    this.height = 560;

    // Game state
    this.screen = "menu"; // "menu" | "howto" | "levels" | "playing" | "success" | "closed"
    this.environment = "classroom"; // "classroom" | "space"
    this.levelIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.inventory = [];
    this.maxInventory = 5;
    this.levelDuration = 45;
    this.timeLeft = this.levelDuration;
    this.levelEnding = false;
    this.lastTimestamp = performance.now();
    this.showHint = false;
    this.feedback = { text: "", color: "#38bdf8", timer: 0 };

    // Interactive elements
    this.tiles = [];
    this.slots = [];
    this.buttons = [];
    this.menuButtons = [
      { id: "play", text: "Play", x: 290, y: 205, w: 220, h: 44, color: "#10b981" },
      { id: "levels", text: "Level Selection", x: 290, y: 258, w: 220, h: 44, color: "#8b5cf6" },
      { id: "howto", text: "Instructions", x: 290, y: 311, w: 220, h: 44, color: "#3b82f6" },
      { id: "env", text: "Theme: Classroom", x: 290, y: 364, w: 220, h: 44, color: "#0ea5e9" },
      { id: "exit", text: "Exit", x: 290, y: 417, w: 220, h: 44, color: "#ef4444" }
    ];
    this.levelButtons = WORD_BANK.map((entry, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      return {
        id: `level-${i}`,
        index: i,
        text: `Level ${i + 1}`,
        subtext: entry.category,
        x: 130 + col * 140,
        y: 205 + row * 95,
        w: 122,
        h: 76,
        color: "#3b82f6"
      };
    });
    this.backButton = { id: "back", text: "Back to Menu", x: 300, y: 425, w: 200, h: 48, color: "#6366f1" };
    this.nextLevelButton = { id: "nextLevel", text: "Next Level", x: 290, y: 345, w: 220, h: 52, color: "#10b981" };
    this.retryButton = { id: "retry", text: "Try Again", x: 290, y: 345, w: 220, h: 52, color: "#f59e0b" };
    this.hudMenuButton = { id: "menu", text: "Menu", x: 24, y: 18, w: 72, h: 36, color: "#64748b" };
    this.hudEnvButton = { id: "hudEnv", text: "Space", x: 102, y: 18, w: 72, h: 36, color: "#0ea5e9" };
    this.gates = [
      { id: "gate-left", label: "Left Path", open: true, x: 36, y: 418, w: 96, h: 32, barX: 36, barW: 210, barY: 322 },
      { id: "gate-right", label: "Right Path", open: true, x: 668, y: 418, w: 96, h: 32, barX: 554, barW: 210, barY: 322 }
    ];
    this.particles = [];
    this.floatingLetters = this.createFloatingLetters(18);
    this.collectibles = [];
    this.hoveredId = null;
    this.keys = { left: false, right: false };
    this.player = {
      x: this.width / 2,
      y: 518,
      w: 36,
      h: 42,
      speed: 4.2,
      facing: 1,
      walkPhase: 0
    };

    this.setupCanvasResolution();
    this.loadLevel(this.levelIndex);
    this.bindEvents();
    this.loop();
  }

  setupCanvasResolution() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Responsive CSS display sizing within single-screen container
    const parent = this.canvas.parentElement;
    if (parent) {
      const availW = parent.clientWidth - 16;
      const availH = parent.clientHeight - 16;
      const scale = Math.min(availW / this.width, availH / this.height, 1);
      if (scale > 0) {
        this.canvas.style.width = `${Math.floor(this.width * scale)}px`;
        this.canvas.style.height = `${Math.floor(this.height * scale)}px`;
      }
    }
  }

  restartGame() {
    this.levelIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.particles = [];
    this.screen = "playing";
    this.loadLevel(0);
  }

  loadLevel(index) {
    const entry = WORD_BANK[index % WORD_BANK.length];
    this.currentEntry = entry;
    this.showHint = false;
    this.inventory = [];
    this.feedback.timer = 0;
    this.maxInventory = entry.word.length + 2;
    this.timeLeft = this.levelDuration;
    this.levelEnding = false;
    this.lastTimestamp = performance.now();

    // Shuffle letters for the tile rack
    const letters = entry.word.split("");
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }

    const tileSize = 64;
    const gap = 14;
    const totalW = letters.length * tileSize + (letters.length - 1) * gap;
    const startX = (this.width - totalW) / 2;

    this.tiles = letters.map((char, i) => ({
      id: `tile-${i}`,
      char,
      x: startX + i * (tileSize + gap),
      y: 350,
      w: tileSize,
      h: tileSize,
      used: false
    }));

    this.slots = letters.map((_, i) => ({
      id: `slot-${i}`,
      x: startX + i * (tileSize + gap),
      y: 220,
      w: tileSize,
      h: tileSize,
      tileIndex: null,
      collectedChar: null
    }));

    this.setupButtons();
    this.collectibles = this.createCollectiblesForWord(entry.word);
  }

  setupButtons() {
    const btnW = 120;
    const btnH = 44;
    const gap = 18;
    const labels = [
      { id: "submit", text: "Submit", color: "#10b981" },
      { id: "clear", text: "Clear", color: "#f59e0b" },
      { id: "shuffle", text: "Shuffle", color: "#6366f1" },
      { id: "hint", text: "Hint", color: "#ec4899" }
    ];
    const totalW = labels.length * btnW + (labels.length - 1) * gap;
    const startX = (this.width - totalW) / 2;

    this.buttons = labels.map((b, i) => ({
      ...b,
      x: startX + i * (btnW + gap),
      y: 465,
      w: btnW,
      h: btnH
    }));
  }

  bindEvents() {
    this.canvas.addEventListener("mousemove", (e) => {
      const pos = this.getMousePos(e);
      this.hoveredId = this.hitTest(pos.x, pos.y);
    });

    this.canvas.addEventListener("click", (e) => {
      const pos = this.getMousePos(e);
      this.handleClick(pos.x, pos.y);
    });

    window.addEventListener("resize", () => this.setupCanvasResolution());

    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.keys.right = true;
      if (e.key === "Enter") this.submitWord();
      if (e.key === "Backspace") this.removeLastLetter();
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.keys.right = false;
    });
  }

  getMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.width / rect.width;
    const scaleY = this.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  hitTest(x, y) {
    if (this.screen === "menu") {
      for (const btn of this.menuButtons) {
        if (this.inRect(x, y, btn)) return btn.id;
      }
      return null;
    }
    if (this.screen === "levels") {
      for (const btn of this.levelButtons) {
        if (this.inRect(x, y, btn)) return btn.id;
      }
      if (this.inRect(x, y, this.backButton)) return this.backButton.id;
      return null;
    }
    if (this.screen === "howto" || this.screen === "closed") {
      if (this.inRect(x, y, this.backButton)) return this.backButton.id;
      return null;
    }
    if (this.screen === "success") {
      if (this.inRect(x, y, this.nextLevelButton)) return this.nextLevelButton.id;
      if (this.inRect(x, y, this.backButton)) return this.backButton.id;
      return null;
    }
    if (this.screen === "gameover") {
      if (this.inRect(x, y, this.retryButton)) return this.retryButton.id;
      if (this.inRect(x, y, this.backButton)) return this.backButton.id;
      return null;
    }

    if (this.inRect(x, y, this.hudMenuButton)) return this.hudMenuButton.id;
    if (this.inRect(x, y, this.hudEnvButton)) return this.hudEnvButton.id;
    for (const gate of this.gates) {
      if (this.inRect(x, y, gate)) return gate.id;
    }
    for (const invBtn of this.getInventoryButtons()) {
      if (this.inRect(x, y, invBtn)) return invBtn.id;
    }
    for (const tile of this.tiles) {
      if (!tile.used && this.inRect(x, y, tile)) return tile.id;
    }
    for (const slot of this.slots) {
      if ((slot.tileIndex !== null || slot.collectedChar !== null) && this.inRect(x, y, slot)) return slot.id;
    }
    for (const btn of this.buttons) {
      if (this.inRect(x, y, btn)) return btn.id;
    }
    return null;
  }

  inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  toggleEnvironment() {
    this.environment = this.environment === "classroom" ? "space" : "classroom";
    const envBtn = this.menuButtons.find((b) => b.id === "env");
    if (envBtn) {
      envBtn.text = this.environment === "classroom" ? "Theme: Classroom" : "Theme: Space";
    }
    this.hudEnvButton.text = this.environment === "classroom" ? "Space" : "Class";
  }

  getInventoryButtons() {
    const visible = this.inventory.slice(-5);
    return visible.map((char, i) => ({
      id: `inv-${i}`,
      invIndex: this.inventory.length - visible.length + i,
      char,
      x: 186 + i * 34,
      y: 515,
      w: 28,
      h: 28
    }));
  }

  handleClick(x, y) {
    if (this.screen === "menu") {
      for (const btn of this.menuButtons) {
        if (this.inRect(x, y, btn)) {
          if (btn.id === "play") {
            this.restartGame();
          } else if (btn.id === "levels") {
            this.screen = "levels";
          } else if (btn.id === "howto") {
            this.screen = "howto";
          } else if (btn.id === "env") {
            this.toggleEnvironment();
          } else if (btn.id === "exit") {
            this.screen = "closed";
            window.close();
          }
          return;
        }
      }
      return;
    }

    if (this.screen === "levels") {
      for (const btn of this.levelButtons) {
        if (this.inRect(x, y, btn)) {
          this.screen = "playing";
          this.levelIndex = btn.index;
          this.score = 0;
          this.streak = 0;
          this.loadLevel(this.levelIndex);
          return;
        }
      }
      if (this.inRect(x, y, this.backButton)) {
        this.screen = "menu";
      }
      return;
    }

    if (this.screen === "howto" || this.screen === "closed") {
      if (this.inRect(x, y, this.backButton)) {
        this.screen = "menu";
      }
      return;
    }

    if (this.screen === "success") {
      if (this.inRect(x, y, this.nextLevelButton)) {
        if (this.levelIndex >= WORD_BANK.length) {
          this.restartGame();
        } else {
          this.screen = "playing";
          this.loadLevel(this.levelIndex);
        }
        return;
      }
      if (this.inRect(x, y, this.backButton)) {
        this.screen = "menu";
      }
      return;
    }

    if (this.screen === "gameover") {
      if (this.inRect(x, y, this.retryButton)) {
        this.restartGame();
        return;
      }
      if (this.inRect(x, y, this.backButton)) {
        this.screen = "menu";
      }
      return;
    }

    if (this.inRect(x, y, this.hudMenuButton)) {
      this.screen = "menu";
      return;
    }
    if (this.inRect(x, y, this.hudEnvButton)) {
      this.toggleEnvironment();
      return;
    }
    for (const gate of this.gates) {
      if (this.inRect(x, y, gate)) {
        gate.open = !gate.open;
        this.setFeedback(
          `${gate.label} ${gate.open ? "OPENED" : "CLOSED"}!`,
          gate.open ? "#10b981" : "#f59e0b",
          75
        );
        return;
      }
    }

    // Check collected inventory letters
    for (const invBtn of this.getInventoryButtons()) {
      if (this.inRect(x, y, invBtn)) {
        const targetWord = this.currentEntry.word;
        // Prefer placing into a matching empty slot in the target word
        let targetSlot = this.slots.find(
          (s, idx) => s.tileIndex === null && s.collectedChar === null && targetWord[idx] === invBtn.char
        );
        // Fallback to any empty slot
        if (!targetSlot) {
          targetSlot = this.slots.find((s) => s.tileIndex === null && s.collectedChar === null);
        }
        if (targetSlot) {
          targetSlot.collectedChar = invBtn.char;
          this.inventory.splice(invBtn.invIndex, 1);
        }
        return;
      }
    }

    // Check tiles
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      if (!tile.used && this.inRect(x, y, tile)) {
        const emptySlot = this.slots.find((s) => s.tileIndex === null && s.collectedChar === null);
        if (emptySlot) {
          tile.used = true;
          emptySlot.tileIndex = i;
        }
        return;
      }
    }

    // Check slots (return tile or collected letter)
    for (const slot of this.slots) {
      if (slot.tileIndex !== null && this.inRect(x, y, slot)) {
        this.tiles[slot.tileIndex].used = false;
        slot.tileIndex = null;
        return;
      }
      if (slot.collectedChar !== null && this.inRect(x, y, slot)) {
        this.inventory.push(slot.collectedChar);
        slot.collectedChar = null;
        return;
      }
    }

    // Check buttons
    for (const btn of this.buttons) {
      if (this.inRect(x, y, btn)) {
        if (btn.id === "submit") this.submitWord();
        if (btn.id === "clear") this.clearSlots();
        if (btn.id === "shuffle") this.shuffleTiles();
        if (btn.id === "hint") {
          this.showHint = true;
          this.setFeedback(`Hint: ${this.currentEntry.hint}`, "#f472b6", 240);
        }
        return;
      }
    }
  }

  removeLastLetter() {
    for (let i = this.slots.length - 1; i >= 0; i--) {
      if (this.slots[i].tileIndex !== null) {
        this.tiles[this.slots[i].tileIndex].used = false;
        this.slots[i].tileIndex = null;
        break;
      }
      if (this.slots[i].collectedChar !== null) {
        this.inventory.push(this.slots[i].collectedChar);
        this.slots[i].collectedChar = null;
        break;
      }
    }
  }

  clearSlots() {
    for (const slot of this.slots) {
      if (slot.tileIndex !== null) {
        this.tiles[slot.tileIndex].used = false;
        slot.tileIndex = null;
      }
      if (slot.collectedChar !== null) {
        this.inventory.push(slot.collectedChar);
        slot.collectedChar = null;
      }
    }
  }

  shuffleTiles() {
    this.clearSlots();
    const chars = this.tiles.map((t) => t.char);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    this.tiles.forEach((t, i) => {
      t.char = chars[i];
    });
  }

  submitWord() {
    const built = this.slots
      .map((s) => {
        if (s.tileIndex !== null) return this.tiles[s.tileIndex].char;
        if (s.collectedChar !== null) return s.collectedChar;
        return "";
      })
      .join("");

    if (built.length < this.currentEntry.word.length) {
      this.setFeedback("Fill all letter slots first!", "#fbbf24", 120);
      return;
    }

    if (built === this.currentEntry.word) {
      this.streak += 1;
      const points = 100 + (this.streak - 1) * 25;
      this.score += points;
      this.completedEntry = this.currentEntry;
      this.spawnParticles(this.width / 2, 240, "#34d399");
      this.levelIndex += 1;
      this.screen = "success";
    } else {
      this.streak = 0;
      this.setFeedback("Not quite! Try rearranging the letters.", "#f87171", 140);
    }
  }

  setFeedback(text, color, timer) {
    this.feedback = { text, color, timer };
  }

  spawnParticles(x, y, color) {
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 45 + Math.random() * 20,
        color
      });
    }
  }

  createFloatingLetters(count) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const colors = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        char: alphabet[Math.floor(Math.random() * alphabet.length)],
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 18 + Math.random() * 20,
        speedY: 0.25 + Math.random() * 0.45,
        swayAmp: 0.3 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        rotation: (Math.random() - 0.5) * 0.4,
        color: colors[i % colors.length],
        alpha: 0.14 + Math.random() * 0.14
      });
    }
    return items;
  }

  createCollectiblesForWord(word) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const colors = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];
    const letters = word.split("");
    // Add 3 extra random letters around the screen
    for (let i = 0; i < 3; i++) {
      letters.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
    return letters.map((char, i) => ({
      char,
      x: 60 + Math.random() * (this.width - 120),
      y: -30 - Math.random() * 240,
      radius: 18,
      speedY: 1.0 + Math.random() * 0.9,
      swayPhase: Math.random() * Math.PI * 2,
      color: colors[i % colors.length]
    }));
  }

  respawnCollectible(c) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    c.char = alphabet[Math.floor(Math.random() * alphabet.length)];
    c.x = 50 + Math.random() * (this.width - 100);
    c.y = -30 - Math.random() * 120;
    c.speedY = 1.0 + Math.random() * 1.1;
  }

  update(dt = 1 / 60) {
    if (this.feedback.timer > 0) this.feedback.timer -= 1;

    if (this.screen === "playing" && !this.levelEnding) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft === 0) {
        this.levelEnding = true;
        this.streak = 0;
        this.screen = "gameover";
      }
    }

    for (const fl of this.floatingLetters) {
      fl.y -= fl.speedY;
      fl.phase += 0.02;
      fl.x += Math.sin(fl.phase) * fl.swayAmp;
      if (fl.y < -30) {
        fl.y = this.height + 30;
        fl.x = Math.random() * this.width;
      }
    }

    if (this.screen === "playing") {
      let move = 0;
      if (this.keys.left) move -= 1;
      if (this.keys.right) move += 1;

      if (move !== 0) {
        this.player.x += move * this.player.speed;
        this.player.facing = move;
        this.player.walkPhase += 0.25;
        const halfW = this.player.w / 2 + 8;
        this.player.x = Math.max(halfW, Math.min(this.width - halfW, this.player.x));
      } else {
        this.player.walkPhase = 0;
      }

      // Update floating collectible letters & check player collision
      const swayMult = this.environment === "space" ? 1.8 : 0.6;
      const speedMult = this.environment === "space" ? 1.25 : 1.0;
      for (const c of this.collectibles) {
        c.y += c.speedY * speedMult;
        c.swayPhase += 0.04;
        c.x += Math.sin(c.swayPhase) * swayMult;
        c.x = Math.max(24, Math.min(this.width - 24, c.x));

        // Block collectible letters if a gate path is closed
        for (const gate of this.gates) {
          if (
            !gate.open &&
            c.x >= gate.barX &&
            c.x <= gate.barX + gate.barW &&
            c.y + c.radius >= gate.barY &&
            c.y - c.radius <= gate.barY + 8
          ) {
            c.y = gate.barY - c.radius - 2;
          }
        }

        const dx = c.x - this.player.x;
        const dy = c.y - this.player.y;
        if (Math.hypot(dx, dy) < c.radius + 22) {
          if (this.inventory.length >= this.maxInventory) {
            this.setFeedback(
              `Bag full (${this.inventory.length}/${this.maxInventory})! Choose useful letters carefully!`,
              "#f59e0b",
              75
            );
            this.respawnCollectible(c);
          } else {
            this.score += 15;
            this.inventory.push(c.char);
            this.spawnParticles(c.x, c.y, c.color);
            this.setFeedback(`Collected '${c.char}'! Added to bag (+15 pts)`, "#38bdf8", 75);
            this.respawnCollectible(c);
          }
        } else if (c.y > this.height + 30) {
          this.respawnCollectible(c);
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life -= 1;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  drawRoundedRect(x, y, w, h, r, fill, stroke = null) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  drawSpaceBackground() {
    const ctx = this.ctx;

    // Deep cosmic sky
    const sky = ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, "#0f172a");
    sky.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.width, this.height);

    // Twinkling stars
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    for (let i = 0; i < 36; i++) {
      const sx = (i * 97) % this.width;
      const sy = (i * 53) % this.height;
      const r = (i % 3) + 1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cosmic chalkboard
    this.drawRoundedRect(36, 98, this.width - 72, 210, 16, "#1e293b", "#38bdf8");

    // Floating alphabet letters
    for (const fl of this.floatingLetters) {
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rotation);
      ctx.globalAlpha = fl.alpha + 0.08;
      ctx.fillStyle = fl.color;
      ctx.font = `800 ${Math.round(fl.size)}px Nunito, Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fl.char, 0, 0);
      ctx.restore();
    }
  }

  drawClassroomBackground() {
    const ctx = this.ctx;

    // Warm classroom wall
    const wall = ctx.createLinearGradient(0, 0, 0, this.height);
    wall.addColorStop(0, "#fffbeb");
    wall.addColorStop(1, "#fef3c7");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle notebook / ruled lines on the wall
    ctx.strokeStyle = "rgba(59, 130, 246, 0.08)";
    ctx.lineWidth = 1;
    for (let y = 40; y < this.height; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    // Classroom chalkboard in the upper-center area
    this.drawRoundedRect(36, 98, this.width - 72, 210, 16, "#14532d", "#b45309");
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 102, this.width - 80, 202);

    // Floating alphabet letters
    for (const fl of this.floatingLetters) {
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rotation);
      ctx.globalAlpha = fl.alpha;
      ctx.fillStyle = fl.color;
      ctx.font = `800 ${Math.round(fl.size)}px Nunito, Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fl.char, 0, 0);
      ctx.restore();
    }
  }

  renderMenu() {
    const ctx = this.ctx;
    this.drawRoundedRect(160, 95, 480, 380, 20, "rgba(255, 255, 255, 0.94)", "#fbbf24");

    ctx.fillStyle = "#1d4ed8";
    ctx.font = "800 42px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WordCraft", this.width / 2, 145);

    ctx.fillStyle = "#475569";
    ctx.font = "600 16px Nunito, Segoe UI, sans-serif";
    ctx.fillText("Build words, learn meanings & boost your vocabulary!", this.width / 2, 185);

    for (const btn of this.menuButtons) {
      const isHovered = this.hoveredId === btn.id;
      ctx.save();
      ctx.globalAlpha = isHovered ? 1 : 0.92;
      this.drawRoundedRect(btn.x, btn.y, btn.w, btn.h, 12, btn.color, isHovered ? "#1e293b" : null);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 19px Nunito, Segoe UI, sans-serif";
      ctx.fillText(btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
      ctx.restore();
    }
  }

  renderLevels() {
    const ctx = this.ctx;
    this.drawRoundedRect(100, 95, 600, 405, 20, "rgba(255, 255, 255, 0.95)", "#8b5cf6");

    ctx.fillStyle = "#6d28d9";
    ctx.font = "800 30px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Select a Level", this.width / 2, 145);

    for (const btn of this.levelButtons) {
      const isHovered = this.hoveredId === btn.id;
      this.drawRoundedRect(btn.x, btn.y, btn.w, btn.h, 12, btn.color, isHovered ? "#1e293b" : "#93c5fd");
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 17px Nunito, Segoe UI, sans-serif";
      ctx.fillText(btn.text, btn.x + btn.w / 2, btn.y + 28);
      ctx.fillStyle = "#e0f2fe";
      ctx.font = "600 13px Nunito, Segoe UI, sans-serif";
      ctx.fillText(btn.subtext, btn.x + btn.w / 2, btn.y + 52);
    }

    const back = this.backButton;
    const isHovered = this.hoveredId === back.id;
    this.drawRoundedRect(back.x, back.y, back.w, back.h, 12, back.color, isHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
    ctx.fillText(back.text, back.x + back.w / 2, back.y + back.h / 2 + 1);
  }

  renderHowTo() {
    const ctx = this.ctx;
    this.drawRoundedRect(90, 75, 620, 425, 20, "rgba(255, 255, 255, 0.96)", "#3b82f6");

    ctx.fillStyle = "#1d4ed8";
    ctx.font = "800 28px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Beginner's Tutorial", this.width / 2, 118);

    const steps = [
      {
        title: "1. Move Your Character",
        desc: "Press Left / Right Arrow keys (or A and D) to walk across the screen.",
        color: "#10b981"
      },
      {
        title: "2. Collect Floating Letters",
        desc: "Touch falling letter bubbles to catch them in your Bag (+15 pts each).",
        color: "#f59e0b"
      },
      {
        title: "3. Arrange & Submit Words",
        desc: "Click Bag letters or Tiles to fill slots (green = right spot!), then Submit!",
        color: "#8b5cf6"
      }
    ];

    steps.forEach((step, i) => {
      const y = 160 + i * 82;
      this.drawRoundedRect(120, y, 560, 68, 12, "#f8fafc", step.color);
      ctx.fillStyle = step.color;
      ctx.font = "800 17px Nunito, Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(step.title, 140, y + 22);

      ctx.fillStyle = "#334155";
      ctx.font = "600 14px Nunito, Segoe UI, sans-serif";
      ctx.fillText(step.desc, 140, y + 46);
    });

    const btn = this.backButton;
    const isHovered = this.hoveredId === btn.id;
    this.drawRoundedRect(btn.x, btn.y, btn.w, btn.h, 12, btn.color, isHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  }

  renderClosed() {
    const ctx = this.ctx;
    this.drawRoundedRect(160, 150, 480, 330, 20, "rgba(255, 255, 255, 0.96)", "#ef4444");

    ctx.fillStyle = "#dc2626";
    ctx.font = "800 32px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Thanks for Playing!", this.width / 2, 230);

    ctx.fillStyle = "#475569";
    ctx.font = "600 16px Nunito, Segoe UI, sans-serif";
    ctx.fillText("You can close this browser tab or return to the menu.", this.width / 2, 285);

    const btn = this.backButton;
    const isHovered = this.hoveredId === btn.id;
    this.drawRoundedRect(btn.x, btn.y, btn.w, btn.h, 12, btn.color, isHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
    ctx.fillText(btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  }

  drawGates() {
    const ctx = this.ctx;
    for (const gate of this.gates) {
      // Draw path barrier
      ctx.save();
      if (gate.open) {
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(gate.barX, gate.barY);
        ctx.lineTo(gate.barX + gate.barW, gate.barY);
        ctx.stroke();
      } else {
        this.drawRoundedRect(gate.barX, gate.barY - 4, gate.barW, 8, 4, "#ef4444", "#ffffff");
      }
      ctx.restore();

      // Draw interactive switch button
      const isHovered = this.hoveredId === gate.id;
      const color = gate.open ? "#10b981" : "#ef4444";
      this.drawRoundedRect(gate.x, gate.y, gate.w, gate.h, 8, color, isHovered ? "#1e293b" : "#ffffff");
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px Nunito, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${gate.label}: ${gate.open ? "ON" : "OFF"}`, gate.x + gate.w / 2, gate.y + gate.h / 2 + 1);
    }
  }

  drawCollectibles() {
    const ctx = this.ctx;
    for (const c of this.collectibles) {
      ctx.save();
      ctx.fillStyle = c.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.char, c.x, c.y + 1);
      ctx.restore();
    }
  }

  drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    const bob = p.walkPhase > 0 ? Math.abs(Math.sin(p.walkPhase)) * 4 : 0;

    ctx.save();
    ctx.translate(p.x, p.y - bob);

    // Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
    ctx.beginPath();
    ctx.ellipse(0, 22 + bob, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    this.drawRoundedRect(-14, -6, 28, 24, 8, "#3b82f6", "#1d4ed8");

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -16, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes (oriented by facing direction)
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(p.facing * 4 - 3, -17, 2.2, 0, Math.PI * 2);
    ctx.arc(p.facing * 4 + 4, -17, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Feet
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(-7, 19, 4, 0, Math.PI * 2);
    ctx.arc(7, 19, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderSuccess() {
    const ctx = this.ctx;
    const allDone = this.levelIndex >= WORD_BANK.length;
    this.drawRoundedRect(130, 95, 540, 405, 20, "rgba(255, 255, 255, 0.96)", "#10b981");

    ctx.fillStyle = "#059669";
    ctx.font = "800 34px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(allDone ? "All Words Completed!" : "Level Complete!", this.width / 2, 150);

    if (this.completedEntry) {
      ctx.fillStyle = "#1d4ed8";
      ctx.font = "800 22px Nunito, Segoe UI, sans-serif";
      ctx.fillText(`Word: ${this.completedEntry.word}`, this.width / 2, 200);

      ctx.fillStyle = "#475569";
      ctx.font = "600 15px Nunito, Segoe UI, sans-serif";
      ctx.fillText(this.completedEntry.definition, this.width / 2, 238, 480);
    }

    ctx.fillStyle = "#d97706";
    ctx.font = "800 26px Nunito, Segoe UI, sans-serif";
    ctx.fillText(`Score: ${this.score}`, this.width / 2, 295);

    const nextBtn = this.nextLevelButton;
    const nextHovered = this.hoveredId === nextBtn.id;
    this.drawRoundedRect(
      nextBtn.x,
      nextBtn.y,
      nextBtn.w,
      nextBtn.h,
      12,
      nextBtn.color,
      nextHovered ? "#1e293b" : null
    );
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 19px Nunito, Segoe UI, sans-serif";
    ctx.fillText(allDone ? "Play Again" : "Next Level", nextBtn.x + nextBtn.w / 2, nextBtn.y + nextBtn.h / 2 + 1);

    const back = this.backButton;
    const backHovered = this.hoveredId === back.id;
    this.drawRoundedRect(back.x, back.y, back.w, back.h, 12, back.color, backHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
    ctx.fillText(back.text, back.x + back.w / 2, back.y + back.h / 2 + 1);
  }

  renderGameOver() {
    const ctx = this.ctx;
    this.drawRoundedRect(140, 100, 520, 395, 20, "rgba(255, 255, 255, 0.96)", "#f59e0b");

    ctx.fillStyle = "#dc2626";
    ctx.font = "800 36px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Game Over", this.width / 2, 148);

    ctx.fillStyle = "#475569";
    ctx.font = "600 16px Nunito, Segoe UI, sans-serif";
    ctx.fillText("Time ran out before the word was completed!", this.width / 2, 184);
    ctx.fillText(`Target Word: ${this.currentEntry.word}  |  Level Reached: ${this.levelIndex + 1}`, this.width / 2, 224);

    ctx.fillStyle = "#1d4ed8";
    ctx.font = "800 26px Nunito, Segoe UI, sans-serif";
    ctx.fillText(`Final Score: ${this.score}`, this.width / 2, 290);

    const retry = this.retryButton;
    const retryHovered = this.hoveredId === retry.id;
    this.drawRoundedRect(retry.x, retry.y, retry.w, retry.h, 12, retry.color, retryHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 19px Nunito, Segoe UI, sans-serif";
    ctx.fillText(retry.text, retry.x + retry.w / 2, retry.y + retry.h / 2 + 1);

    const back = this.backButton;
    const backHovered = this.hoveredId === back.id;
    this.drawRoundedRect(back.x, back.y, back.w, back.h, 12, back.color, backHovered ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Nunito, Segoe UI, sans-serif";
    ctx.fillText(back.text, back.x + back.w / 2, back.y + back.h / 2 + 1);
  }

  render() {
    const ctx = this.ctx;

    if (this.environment === "space") {
      this.drawSpaceBackground();
    } else {
      this.drawClassroomBackground();
    }

    if (this.screen === "menu") {
      this.renderMenu();
      return;
    }
    if (this.screen === "levels") {
      this.renderLevels();
      return;
    }
    if (this.screen === "howto") {
      this.renderHowTo();
      return;
    }
    if (this.screen === "closed") {
      this.renderClosed();
      return;
    }
    if (this.screen === "success") {
      this.renderSuccess();
      return;
    }
    if (this.screen === "gameover") {
      this.renderGameOver();
      return;
    }

    // Top HUD bar
    this.drawRoundedRect(24, 18, this.width - 48, 60, 14, "#ffffff", "#e2e8f0");

    // Menu & Environment buttons in HUD
    const mBtn = this.hudMenuButton;
    this.drawRoundedRect(mBtn.x + 12, mBtn.y + 12, mBtn.w, mBtn.h, 8, mBtn.color, this.hoveredId === mBtn.id ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(mBtn.text, mBtn.x + 12 + mBtn.w / 2, mBtn.y + 12 + mBtn.h / 2 + 1);

    const eBtn = this.hudEnvButton;
    this.drawRoundedRect(eBtn.x + 12, eBtn.y + 12, eBtn.w, eBtn.h, 8, eBtn.color, this.hoveredId === eBtn.id ? "#1e293b" : null);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(eBtn.text, eBtn.x + 12 + eBtn.w / 2, eBtn.y + 12 + eBtn.h / 2 + 1);

    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 17px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Lv ${this.levelIndex + 1}`, 196, 48);

    ctx.fillStyle = "#2563eb";
    ctx.textAlign = "center";
    ctx.fillText(`Category: ${this.currentEntry.category}`, this.width / 2 - 40, 48);

    const secs = Math.ceil(this.timeLeft);
    ctx.fillStyle = secs <= 10 ? "#ef4444" : "#0f766e";
    ctx.fillText(`Time: ${secs}s`, this.width / 2 + 105, 48);

    ctx.fillStyle = "#d97706";
    ctx.textAlign = "right";
    ctx.fillText(`Score: ${this.score}  |  Streak: ${this.streak}`, this.width - 44, 48);

    // Prompt / Feedback banner on chalkboard
    ctx.textAlign = "center";
    ctx.font = "600 15px Nunito, Segoe UI, sans-serif";
    if (this.feedback.timer > 0) {
      ctx.fillStyle = this.feedback.color;
      ctx.fillText(this.feedback.text, this.width / 2, 128, this.width - 110);
    } else {
      ctx.fillStyle = "#bbf7d0";
      ctx.fillText(`Hint: ${this.currentEntry.hint}`, this.width / 2, 128, this.width - 110);
    }

    // Target word display above empty letter slots
    ctx.fillStyle = "#fef08a";
    ctx.font = "800 22px Nunito, Segoe UI, sans-serif";
    ctx.fillText(`Target Word: ${this.currentEntry.word}`, this.width / 2, 175);

    // Word Slots on chalkboard
    const targetWord = this.currentEntry.word;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const isHovered = this.hoveredId === slot.id;
      const hasLetter = slot.tileIndex !== null || slot.collectedChar !== null;
      const ch = slot.tileIndex !== null ? this.tiles[slot.tileIndex].char : slot.collectedChar;
      const isCorrect = hasLetter && ch === targetWord[i];

      let fill = "rgba(255,255,255,0.14)";
      let stroke = isHovered ? "#fde047" : "rgba(255,255,255,0.45)";
      if (hasLetter) {
        fill = isCorrect ? "#bbf7d0" : "#fef08a";
        stroke = isHovered ? "#1e293b" : isCorrect ? "#16a34a" : "#f59e0b";
      }

      this.drawRoundedRect(slot.x, slot.y, slot.w, slot.h, 12, fill, stroke);

      if (hasLetter) {
        ctx.fillStyle = isCorrect ? "#14532d" : "#1e293b";
        ctx.font = "bold 28px Nunito, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ch, slot.x + slot.w / 2, slot.y + slot.h / 2 + 2);
      }
    }

    // Letter Tiles Rack
    const tileColors = ["#3b82f6", "#ec4899", "#8b5cf6", "#06b6d4", "#f97316", "#10b981"];
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      if (tile.used) {
        this.drawRoundedRect(tile.x, tile.y, tile.w, tile.h, 12, "rgba(148,163,184,0.2)", "#cbd5e1");
        continue;
      }
      const isHovered = this.hoveredId === tile.id;
      const baseColor = tileColors[i % tileColors.length];
      this.drawRoundedRect(
        tile.x,
        tile.y,
        tile.w,
        tile.h,
        12,
        baseColor,
        isHovered ? "#1e293b" : "#ffffff"
      );
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px Nunito, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tile.char, tile.x + tile.w / 2, tile.y + tile.h / 2 + 2);
    }

    // Control Buttons
    for (const btn of this.buttons) {
      const isHovered = this.hoveredId === btn.id;
      ctx.save();
      ctx.globalAlpha = isHovered ? 1 : 0.88;
      this.drawRoundedRect(btn.x, btn.y, btn.w, btn.h, 10, btn.color);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 16px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / 60);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Interactive path gate switches
    this.drawGates();

    // Collectible alphabet letters
    this.drawCollectibles();

    // Player character
    this.drawPlayer();

    // Player letter inventory badge with clickable collected letters & remaining capacity
    const remainingCap = Math.max(0, this.maxInventory - this.inventory.length);
    this.drawRoundedRect(24, 510, 360, 38, 10, "rgba(255, 255, 255, 0.94)", "#cbd5e1");
    ctx.fillStyle = remainingCap === 0 ? "#dc2626" : "#334155";
    ctx.font = "bold 13px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Bag (${this.inventory.length}/${this.maxInventory}, Left: ${remainingCap}):`, 34, 529);

    const invButtons = this.getInventoryButtons();
    if (invButtons.length === 0) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 13px Nunito, Segoe UI, sans-serif";
      ctx.fillText("Catch letters!", 186, 529);
    } else {
      for (const invBtn of invButtons) {
        const isHovered = this.hoveredId === invBtn.id;
        this.drawRoundedRect(
          invBtn.x,
          invBtn.y,
          invBtn.w,
          invBtn.h,
          6,
          isHovered ? "#2563eb" : "#3b82f6",
          isHovered ? "#1e293b" : "#93c5fd"
        );
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 14px Nunito, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(invBtn.char, invBtn.x + invBtn.w / 2, invBtn.y + invBtn.h / 2 + 1);
      }
    }
  }

  loop(timestamp = performance.now()) {
    const dt = Math.min(0.1, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    this.update(dt);
    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }
}
