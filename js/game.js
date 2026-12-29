class WordBuilderGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 800;
    this.height = 560;

    // Game state
    this.levelIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.showHint = false;
    this.feedback = { text: "", color: "#38bdf8", timer: 0 };

    // Interactive elements
    this.tiles = [];
    this.slots = [];
    this.buttons = [];
    this.particles = [];
    this.hoveredId = null;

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
  }

  loadLevel(index) {
    const entry = WORD_BANK[index % WORD_BANK.length];
    this.currentEntry = entry;
    this.showHint = false;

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
      tileIndex: null
    }));

    this.setupButtons();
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

    window.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.submitWord();
      if (e.key === "Backspace") this.removeLastLetter();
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
    for (const tile of this.tiles) {
      if (!tile.used && this.inRect(x, y, tile)) return tile.id;
    }
    for (const slot of this.slots) {
      if (slot.tileIndex !== null && this.inRect(x, y, slot)) return slot.id;
    }
    for (const btn of this.buttons) {
      if (this.inRect(x, y, btn)) return btn.id;
    }
    return null;
  }

  inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  handleClick(x, y) {
    // Check tiles
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      if (!tile.used && this.inRect(x, y, tile)) {
        const emptySlot = this.slots.find((s) => s.tileIndex === null);
        if (emptySlot) {
          tile.used = true;
          emptySlot.tileIndex = i;
        }
        return;
      }
    }

    // Check slots (return tile to rack)
    for (const slot of this.slots) {
      if (slot.tileIndex !== null && this.inRect(x, y, slot)) {
        this.tiles[slot.tileIndex].used = false;
        slot.tileIndex = null;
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
    }
  }

  clearSlots() {
    for (const slot of this.slots) {
      if (slot.tileIndex !== null) {
        this.tiles[slot.tileIndex].used = false;
        slot.tileIndex = null;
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
      .map((s) => (s.tileIndex !== null ? this.tiles[s.tileIndex].char : ""))
      .join("");

    if (built.length < this.currentEntry.word.length) {
      this.setFeedback("Fill all letter slots first!", "#fbbf24", 120);
      return;
    }

    if (built === this.currentEntry.word) {
      this.streak += 1;
      const points = 100 + (this.streak - 1) * 25;
      this.score += points;
      this.spawnParticles(this.width / 2, 240, "#34d399");
      this.setFeedback(
        `Correct! +${points} pts — ${this.currentEntry.definition}`,
        "#34d399",
        240
      );
      this.levelIndex += 1;
      setTimeout(() => this.loadLevel(this.levelIndex), 1400);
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

  update() {
    if (this.feedback.timer > 0) this.feedback.timer -= 1;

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

  render() {
    const ctx = this.ctx;

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    bg.addColorStop(0, "#1e293b");
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Top HUD bar
    this.drawRoundedRect(24, 20, this.width - 48, 64, 12, "rgba(255,255,255,0.06)");
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 18px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Level ${this.levelIndex + 1}`, 44, 52);

    ctx.fillStyle = "#38bdf8";
    ctx.textAlign = "center";
    ctx.fillText(`Category: ${this.currentEntry.category}`, this.width / 2, 52);

    ctx.fillStyle = "#fbbf24";
    ctx.textAlign = "right";
    ctx.fillText(`Score: ${this.score}  |  Streak: ${this.streak}`, this.width - 44, 52);

    // Prompt / Feedback banner
    ctx.textAlign = "center";
    ctx.font = "600 16px Segoe UI, sans-serif";
    if (this.feedback.timer > 0) {
      ctx.fillStyle = this.feedback.color;
      ctx.fillText(this.feedback.text, this.width / 2, 145, this.width - 80);
    } else {
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("Tap the letter tiles below to spell the word", this.width / 2, 145);
    }

    // Word Slots
    for (const slot of this.slots) {
      const isHovered = this.hoveredId === slot.id;
      this.drawRoundedRect(
        slot.x,
        slot.y,
        slot.w,
        slot.h,
        12,
        slot.tileIndex !== null ? "#334155" : "rgba(255,255,255,0.04)",
        isHovered ? "#38bdf8" : "#475569"
      );

      if (slot.tileIndex !== null) {
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 28px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.tiles[slot.tileIndex].char, slot.x + slot.w / 2, slot.y + slot.h / 2 + 2);
      }
    }

    // Letter Tiles Rack
    for (const tile of this.tiles) {
      if (tile.used) {
        this.drawRoundedRect(tile.x, tile.y, tile.w, tile.h, 12, "rgba(255,255,255,0.03)", "#334155");
        continue;
      }
      const isHovered = this.hoveredId === tile.id;
      this.drawRoundedRect(
        tile.x,
        tile.y,
        tile.w,
        tile.h,
        12,
        isHovered ? "#6366f1" : "#4f46e5",
        "#818cf8"
      );
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px Segoe UI, sans-serif";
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
  }

  loop() {
    this.update();
    this.render();
    requestAnimationFrame(() => this.loop());
  }
}
