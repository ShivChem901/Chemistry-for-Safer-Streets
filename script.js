(function () {
  "use strict";

  var STORAGE_KEY = "nyc-daylighting-lab-v1";
  var TIMES = [0, 2, 4, 6, 8, 10, 12];

  // Physical model per surface. maxDelta = asymptotic temperature rise (°C) at
  // reference conditions (distance 20cm, power 100%). k = heating rate constant.
  // Parameters fit to the illustrative sample data in the teacher answer key.
  var COLORS = [
    { key: "black",     label: "Black",     swatch: "#161616", line: "#161616", dash: [],            marker: "circle",   maxDelta: 26,  k: 0.122 },
    { key: "white",     label: "White",     swatch: "#ffffff", line: "#9a9a9a", dash: [6, 4],         marker: "ring",     maxDelta: 7.5, k: 0.226 },
    { key: "yellow",    label: "Yellow",    swatch: "#ffd400", line: "#caa000", dash: [2, 3],         marker: "square",   maxDelta: 10,  k: 0.192 },
    { key: "green",     label: "Green",     swatch: "#2e8b2e", line: "#147a14", dash: [9, 3, 2, 3],   marker: "triangle", maxDelta: 15,  k: 0.168 },
    { key: "red",       label: "Red",       swatch: "#d1352b", line: "#c62828", dash: [],             marker: "diamond",  maxDelta: 14,  k: 0.162 },
    { key: "unpainted", label: "Unpainted", swatch: "#b7ae9d", line: "#7a6a52", dash: [10, 4],        marker: "cross",    maxDelta: 17,  k: 0.1785 }
  ];

  // ---------- State ----------
  var state = {
    form: {},
    sim: {
      distance: 20,
      power: 100,
      ambient: 22,
      phase: "setup", // setup -> confirmed -> running -> done
      currentIndex: 0, // index into TIMES that has been recorded (0 = none)
      readings: {},    // colorKey -> [temps aligned with TIMES up to currentIndex]
      visibility: {}   // colorKey -> score string
    }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function gaussianNoise(sigma) {
    var u1 = Math.random() || 1e-9;
    var u2 = Math.random();
    var z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return z * sigma;
  }

  function scaleFactor() {
    var powerFactor = state.sim.power / 100;
    var distFactor = Math.pow(20 / state.sim.distance, 2);
    return clamp(powerFactor * distFactor, 0.4, 2.2);
  }

  function computeTemp(color, t) {
    if (t === 0) return state.sim.ambient;
    var scale = scaleFactor();
    var base = state.sim.ambient + color.maxDelta * scale * (1 - Math.exp(-color.k * t));
    var noisy = base + gaussianNoise(0.4);
    return Math.round(clamp(noisy, state.sim.ambient, 95));
  }

  // ---------- Persistence ----------
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveStatus("Saved");
    } catch (e) {
      setSaveStatus("Not saved");
    }
  }

  var saveStatusTimer = null;
  function setSaveStatus(text) {
    var el = document.getElementById("saveStatus");
    if (!el) return;
    el.textContent = text;
    clearTimeout(saveStatusTimer);
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.form = parsed.form || {};
        if (parsed.sim) {
          state.sim = Object.assign(state.sim, parsed.sim);
        }
      }
    } catch (e) { /* ignore corrupt storage */ }
  }

  function applyFormStateToDom() {
    var els = document.querySelectorAll("[data-save]");
    els.forEach(function (el) {
      var key = el.getAttribute("data-save");
      if (!(key in state.form)) return;
      var val = state.form[key];
      if (el.type === "checkbox") {
        el.checked = !!val;
      } else if (el.type === "radio") {
        el.checked = (el.value === val);
      } else {
        el.value = val;
      }
    });
    updateCompletionTimestamp();
  }

  function bindFormPersistence() {
    document.addEventListener("input", handleFormEvent);
    document.addEventListener("change", handleFormEvent);
  }

  function handleFormEvent(e) {
    var el = e.target;
    if (!el || !el.hasAttribute || !el.hasAttribute("data-save")) return;
    var key = el.getAttribute("data-save");
    if (el.type === "checkbox") {
      state.form[key] = el.checked;
      if (key === "completed") updateCompletionTimestamp(true);
    } else if (el.type === "radio") {
      if (el.checked) state.form[key] = el.value;
    } else {
      state.form[key] = el.value;
    }
    saveState();
  }

  function updateCompletionTimestamp(stampNow) {
    var el = document.getElementById("completionTimestamp");
    if (!el) return;
    var checked = !!state.form.completed;
    if (checked && stampNow && !state.form.completedAt) {
      state.form.completedAt = new Date().toString();
    }
    if (!checked) {
      el.textContent = "";
    } else {
      el.textContent = state.form.completedAt ? "Marked complete: " + state.form.completedAt : "Marked complete";
    }
  }

  // ---------- Simulation UI ----------
  function renderSampleGrid() {
    var grid = document.getElementById("sampleGrid");
    grid.innerHTML = "";
    COLORS.forEach(function (color) {
      var tile = document.createElement("div");
      tile.className = "sample-tile";
      var swatch = document.createElement("div");
      swatch.className = "sample-swatch";
      swatch.style.background = color.swatch;
      var name = document.createElement("div");
      name.className = "sample-name";
      name.textContent = color.label;
      var temp = document.createElement("div");
      var readings = state.sim.readings[color.key] || [];
      var latest = readings.length ? readings[readings.length - 1] : null;
      temp.className = "sample-temp" + (latest === null ? " pending" : "");
      temp.textContent = latest === null ? "—" : latest + "°C";
      tile.appendChild(swatch);
      tile.appendChild(name);
      tile.appendChild(temp);
      grid.appendChild(tile);
    });
    document.getElementById("elapsedTime").textContent = TIMES[state.sim.currentIndex];
  }

  function renderVisibilityGrid() {
    var grid = document.getElementById("visibilityGrid");
    grid.innerHTML = "";
    COLORS.forEach(function (color) {
      var tile = document.createElement("div");
      tile.className = "vis-tile";
      var swatch = document.createElement("div");
      swatch.className = "vis-swatch";
      swatch.style.background = color.swatch;
      var label = document.createElement("label");
      label.textContent = color.label;
      var select = document.createElement("select");
      select.setAttribute("data-vis-key", color.key);
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Score…";
      select.appendChild(placeholder);
      for (var i = 1; i <= 5; i++) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = i;
        select.appendChild(opt);
      }
      select.value = state.sim.visibility[color.key] || "";
      select.addEventListener("change", function (e) {
        var key = e.target.getAttribute("data-vis-key");
        state.sim.visibility[key] = e.target.value;
        saveState();
        renderSummaryTable();
      });
      tile.appendChild(swatch);
      tile.appendChild(label);
      tile.appendChild(select);
      grid.appendChild(tile);
    });
  }

  function updateSimControlsUI() {
    var distSlider = document.getElementById("distanceSlider");
    var powerSlider = document.getElementById("powerSlider");
    var ambientSlider = document.getElementById("ambientSlider");
    distSlider.value = state.sim.distance;
    powerSlider.value = state.sim.power;
    ambientSlider.value = state.sim.ambient;
    document.getElementById("distanceOut").textContent = state.sim.distance;
    document.getElementById("powerOut").textContent = state.sim.power;
    document.getElementById("ambientOut").textContent = state.sim.ambient;

    var locked = state.sim.phase !== "setup";
    distSlider.disabled = locked;
    powerSlider.disabled = locked;
    ambientSlider.disabled = locked;

    var confirmBtn = document.getElementById("confirmSetupBtn");
    var lampOnBtn = document.getElementById("lampOnBtn");
    var recordBtn = document.getElementById("recordBtn");
    var ffBtn = document.getElementById("fastForwardBtn");
    var lampOffBtn = document.getElementById("lampOffBtn");
    var status = document.getElementById("simStatus");

    confirmBtn.disabled = state.sim.phase !== "setup";
    lampOnBtn.disabled = state.sim.phase !== "confirmed";
    var running = state.sim.phase === "running";
    recordBtn.disabled = !running || state.sim.currentIndex >= TIMES.length - 1;
    ffBtn.disabled = !running || state.sim.currentIndex >= TIMES.length - 1;
    lampOffBtn.disabled = !running;

    if (state.sim.phase === "setup") {
      status.textContent = "Status: adjust setup, then confirm.";
    } else if (state.sim.phase === "confirmed") {
      status.textContent = "Status: setup confirmed and locked. Turn on the lamp to begin.";
    } else if (state.sim.phase === "running") {
      if (state.sim.currentIndex >= TIMES.length - 1) {
        status.textContent = "Status: 12-minute run complete. Turn off the lamp when ready.";
      } else {
        status.textContent = "Status: lamp on, timer running — take readings every 2 minutes.";
      }
    } else if (state.sim.phase === "done") {
      status.textContent = "Status: trial complete and lamp off. Start a new trial to repeat.";
    }
  }

  function recordReading() {
    if (state.sim.currentIndex >= TIMES.length - 1) return;
    state.sim.currentIndex += 1;
    var t = TIMES[state.sim.currentIndex];
    COLORS.forEach(function (color) {
      if (!state.sim.readings[color.key]) state.sim.readings[color.key] = [];
      state.sim.readings[color.key][state.sim.currentIndex] = computeTemp(color, t);
    });
    afterDataChange();
  }

  function afterDataChange() {
    renderSampleGrid();
    updateSimControlsUI();
    renderDataTable();
    renderSummaryTable();
    renderSampleCalcs();
    drawChart();
    saveState();
  }

  function resetTrialReadings() {
    state.sim.currentIndex = 0;
    state.sim.readings = {};
    COLORS.forEach(function (color) {
      state.sim.readings[color.key] = [state.sim.ambient];
    });
  }

  // ---------- Data table (Part 4) ----------
  function renderDataTable() {
    var body = document.getElementById("dataTableBody");
    body.innerHTML = "";
    TIMES.forEach(function (t, idx) {
      var tr = document.createElement("tr");
      var tdTime = document.createElement("td");
      tdTime.textContent = t;
      tdTime.style.fontWeight = "600";
      tr.appendChild(tdTime);
      COLORS.forEach(function (color) {
        var td = document.createElement("td");
        var readings = state.sim.readings[color.key] || [];
        var val = readings[idx];
        if (val === undefined || val === null) {
          td.textContent = "—";
          td.className = "empty";
        } else {
          td.textContent = val;
          td.className = "filled";
        }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  // ---------- Summary table (Part 4) ----------
  function getSurfaceInitialFinal(colorKey) {
    var readings = state.sim.readings[colorKey] || [];
    var initial = readings[0];
    var final = readings[TIMES.length - 1];
    return { initial: initial, final: final };
  }

  function renderSummaryTable() {
    var body = document.getElementById("summaryTableBody");
    body.innerHTML = "";
    COLORS.forEach(function (color) {
      var tr = document.createElement("tr");

      var tdName = document.createElement("td");
      tdName.textContent = color.label;
      tr.appendChild(tdName);

      var vals = getSurfaceInitialFinal(color.key);

      var tdInit = document.createElement("td");
      tdInit.textContent = vals.initial !== undefined ? vals.initial : "—";
      tr.appendChild(tdInit);

      var tdFinal = document.createElement("td");
      tdFinal.textContent = (vals.final !== undefined && state.sim.currentIndex >= TIMES.length - 1) ? vals.final : "—";
      tr.appendChild(tdFinal);

      var tdDelta = document.createElement("td");
      var deltaInput = document.createElement("input");
      deltaInput.type = "number";
      deltaInput.setAttribute("data-save", "delta_" + color.key);
      deltaInput.setAttribute("data-delta-key", color.key);
      deltaInput.value = state.form["delta_" + color.key] || "";
      tdDelta.appendChild(deltaInput);
      tr.appendChild(tdDelta);

      var tdVis = document.createElement("td");
      tdVis.textContent = state.sim.visibility[color.key] || "—";
      tr.appendChild(tdVis);

      var tdRank = document.createElement("td");
      var rankInput = document.createElement("input");
      rankInput.type = "number";
      rankInput.min = "1";
      rankInput.max = "6";
      rankInput.setAttribute("data-save", "rank_" + color.key);
      rankInput.value = state.form["rank_" + color.key] || "";
      tdRank.appendChild(rankInput);
      tr.appendChild(tdRank);

      body.appendChild(tr);
    });
  }

  function checkDeltaValues() {
    var anyChecked = false;
    COLORS.forEach(function (color) {
      var input = document.querySelector('[data-delta-key="' + color.key + '"]');
      if (!input) return;
      var vals = getSurfaceInitialFinal(color.key);
      if (vals.initial === undefined || vals.final === undefined || state.sim.currentIndex < TIMES.length - 1) return;
      var actual = vals.final - vals.initial;
      var entered = parseFloat(input.value);
      input.classList.remove("field-correct", "field-incorrect");
      if (isNaN(entered)) return;
      anyChecked = true;
      if (Math.abs(entered - actual) <= 0.5) {
        input.classList.add("field-correct");
      } else {
        input.classList.add("field-incorrect");
      }
    });
    if (!anyChecked) {
      alert("Complete the 12-minute run and enter your ΔT values first.");
    }
  }

  // ---------- Sample calculations (Part 4) ----------
  function renderSampleCalcs() {
    var container = document.getElementById("sampleCalcs");
    if (container.childElementCount === 2) return; // already built once
    container.innerHTML = "";
    [1, 2].forEach(function (n) {
      var block = document.createElement("div");
      block.className = "calc-block";

      var title = document.createElement("strong");
      title.textContent = "Surface " + n;
      block.appendChild(title);

      var row = document.createElement("div");
      row.className = "row";

      var select = document.createElement("select");
      select.setAttribute("data-save", "calc" + n + "_surface");
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose a surface…";
      select.appendChild(placeholder);
      COLORS.forEach(function (color) {
        var opt = document.createElement("option");
        opt.value = color.key;
        opt.textContent = color.label;
        select.appendChild(opt);
      });
      select.value = state.form["calc" + n + "_surface"] || "";
      row.appendChild(select);

      var deltaEq = document.createElement("span");
      deltaEq.textContent = "ΔT =";
      row.appendChild(deltaEq);

      var finalInput = document.createElement("input");
      finalInput.type = "number";
      finalInput.placeholder = "Tfinal";
      finalInput.setAttribute("data-save", "calc" + n + "_final");
      finalInput.value = state.form["calc" + n + "_final"] || "";
      row.appendChild(finalInput);

      var minus = document.createElement("span");
      minus.textContent = "°C −";
      row.appendChild(minus);

      var initInput = document.createElement("input");
      initInput.type = "number";
      initInput.placeholder = "Tinitial";
      initInput.setAttribute("data-save", "calc" + n + "_initial");
      initInput.value = state.form["calc" + n + "_initial"] || "";
      row.appendChild(initInput);

      var equals = document.createElement("span");
      equals.textContent = "°C =";
      row.appendChild(equals);

      var resultInput = document.createElement("input");
      resultInput.type = "number";
      resultInput.placeholder = "ΔT";
      resultInput.setAttribute("data-save", "calc" + n + "_result");
      resultInput.value = state.form["calc" + n + "_result"] || "";
      row.appendChild(resultInput);

      var unit = document.createElement("span");
      unit.textContent = "°C";
      row.appendChild(unit);

      var checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-check";
      checkBtn.textContent = "Check";
      checkBtn.addEventListener("click", function () {
        var colorKey = select.value;
        var resultSpan = block.querySelector(".check-result");
        if (!colorKey) { alert("Choose a surface first."); return; }
        var vals = getSurfaceInitialFinal(colorKey);
        if (vals.initial === undefined || vals.final === undefined || state.sim.currentIndex < TIMES.length - 1) {
          alert("Finish the 12-minute run for this surface first.");
          return;
        }
        var actual = vals.final - vals.initial;
        var enteredResult = parseFloat(resultInput.value);
        var ok = !isNaN(enteredResult) && Math.abs(enteredResult - actual) <= 0.5 &&
          parseFloat(finalInput.value) === vals.final && parseFloat(initInput.value) === vals.initial;
        resultSpan.textContent = ok ? "✓ Correct" : "✗ Check your numbers";
        resultSpan.className = "check-result " + (ok ? "correct" : "incorrect");
      });
      row.appendChild(checkBtn);

      var resultSpan = document.createElement("span");
      resultSpan.className = "check-result";
      row.appendChild(resultSpan);

      block.appendChild(row);
      container.appendChild(block);
    });
  }

  // ---------- Chart (Part 5) ----------
  function drawChart() {
    var canvas = document.getElementById("tempChart");
    var wrap = canvas.parentElement;
    var cssWidth = wrap.clientWidth - 20;
    var cssHeight = 380;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    canvas.style.width = cssWidth + "px";
    canvas.style.height = cssHeight + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    var styles = getComputedStyle(document.documentElement);
    var textPrimary = styles.getPropertyValue("--text-primary").trim() || "#17181a";
    var textMuted = styles.getPropertyValue("--muted").trim() || "#83817a";
    var gridColor = styles.getPropertyValue("--border").trim() || "#e1e0d9";
    var axisColor = styles.getPropertyValue("--border-strong").trim() || "#c3c2b7";

    var marginLeft = 52, marginRight = 20, marginTop = 30, marginBottom = 44;
    var plotW = cssWidth - marginLeft - marginRight;
    var plotH = cssHeight - marginTop - marginBottom;

    // Determine y-range from data collected so far
    var allVals = [];
    COLORS.forEach(function (color) {
      (state.sim.readings[color.key] || []).forEach(function (v) {
        if (v !== undefined && v !== null) allVals.push(v);
      });
    });
    var yMin = 15, yMax = 45;
    if (allVals.length) {
      yMin = Math.min.apply(null, allVals) - 3;
      yMax = Math.max.apply(null, allVals) + 4;
    }
    yMin = Math.floor(yMin / 5) * 5;
    yMax = Math.ceil(yMax / 5) * 5;
    if (yMax - yMin < 10) yMax = yMin + 10;

    var xMin = 0, xMax = 12;
    function xPix(t) { return marginLeft + (t - xMin) / (xMax - xMin) * plotW; }
    function yPix(v) { return marginTop + (1 - (v - yMin) / (yMax - yMin)) * plotH; }

    // Title
    ctx.fillStyle = textPrimary;
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    var title = (document.getElementById("graphTitleInput").value || "").trim() ||
      "Temperature vs. Time for Colored Surfaces";
    ctx.fillText(title, cssWidth / 2, 18);

    // Gridlines + y ticks
    ctx.strokeStyle = gridColor;
    ctx.fillStyle = textMuted;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "right";
    var yStep = (yMax - yMin) / 5;
    for (var i = 0; i <= 5; i++) {
      var v = yMin + i * yStep;
      var py = yPix(v);
      ctx.beginPath();
      ctx.moveTo(marginLeft, py);
      ctx.lineTo(cssWidth - marginRight, py);
      ctx.stroke();
      ctx.fillText(Math.round(v), marginLeft - 8, py + 4);
    }

    // X ticks
    ctx.textAlign = "center";
    TIMES.forEach(function (t) {
      var px = xPix(t);
      ctx.fillText(t, px, cssHeight - marginBottom + 18);
    });

    // Axes
    ctx.strokeStyle = axisColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginLeft, marginTop);
    ctx.lineTo(marginLeft, cssHeight - marginBottom);
    ctx.lineTo(cssWidth - marginRight, cssHeight - marginBottom);
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = textMuted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Time (min)", marginLeft + plotW / 2, cssHeight - 6);
    ctx.save();
    ctx.translate(14, marginTop + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Temperature (°C)", 0, 0);
    ctx.restore();

    // Data lines
    COLORS.forEach(function (color) {
      var readings = state.sim.readings[color.key] || [];
      var points = [];
      TIMES.forEach(function (t, idx) {
        if (readings[idx] !== undefined && readings[idx] !== null) {
          points.push({ x: t, y: readings[idx] });
        }
      });
      if (points.length < 1) return;

      ctx.setLineDash(color.dash);
      ctx.strokeStyle = color.line;
      ctx.lineWidth = 2.5;
      if (points.length > 1) {
        ctx.beginPath();
        points.forEach(function (p, idx) {
          var px = xPix(p.x), py = yPix(p.y);
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
      ctx.setLineDash([]);

      points.forEach(function (p) {
        drawMarker(ctx, xPix(p.x), yPix(p.y), color);
      });
    });

    renderLegend();
  }

  function drawMarker(ctx, x, y, color) {
    ctx.fillStyle = color.marker === "ring" ? "#ffffff" : color.line;
    ctx.strokeStyle = color.marker === "ring" ? "#666666" : color.line;
    ctx.lineWidth = 1.5;
    var size = 4.5;
    switch (color.marker) {
      case "circle":
        ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
        break;
      case "ring":
        ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case "square":
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
        break;
      case "triangle":
        ctx.beginPath();
        ctx.moveTo(x, y - size); ctx.lineTo(x + size, y + size); ctx.lineTo(x - size, y + size);
        ctx.closePath(); ctx.fill();
        break;
      case "diamond":
        ctx.beginPath();
        ctx.moveTo(x, y - size); ctx.lineTo(x + size, y); ctx.lineTo(x, y + size); ctx.lineTo(x - size, y);
        ctx.closePath(); ctx.fill();
        break;
      case "cross":
        ctx.strokeStyle = color.line;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - size, y - size); ctx.lineTo(x + size, y + size);
        ctx.moveTo(x + size, y - size); ctx.lineTo(x - size, y + size);
        ctx.stroke();
        break;
    }
  }

  function renderLegend() {
    var legend = document.getElementById("chartLegend");
    legend.innerHTML = "";
    COLORS.forEach(function (color) {
      var item = document.createElement("div");
      item.className = "legend-item";
      var line = document.createElement("span");
      line.className = "legend-swatch";
      line.style.borderTopColor = color.line;
      line.style.borderTopStyle = color.dash.length ? "dashed" : "solid";
      var label = document.createElement("span");
      label.textContent = color.label;
      item.appendChild(line);
      item.appendChild(label);
      legend.appendChild(item);
    });
  }

  // ---------- Regents check buttons ----------
  function bindCheckButtons() {
    document.querySelectorAll("[data-check]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetKey = btn.getAttribute("data-check");
        var correct = parseFloat(btn.getAttribute("data-correct"));
        var input = document.querySelector('[data-save="' + targetKey + '"]');
        var resultEl = document.getElementById("check_" + targetKey);
        var entered = parseFloat(input.value);
        var ok = !isNaN(entered) && Math.abs(entered - correct) < 0.01;
        resultEl.textContent = ok ? "✓ Correct" : "✗ Try again";
        resultEl.className = "check-result " + (ok ? "correct" : "incorrect");
      });
    });

    document.getElementById("checkMcBtn").addEventListener("click", function () {
      var choice = state.form.r3_choice;
      var resultEl = document.getElementById("check_r3_choice");
      if (!choice) { resultEl.textContent = "Select an answer first."; resultEl.className = "check-result"; return; }
      var ok = choice === "2";
      resultEl.textContent = ok ? "✓ Correct" : "✗ Not quite — think about which surface converted more incident radiation into thermal energy.";
      resultEl.className = "check-result " + (ok ? "correct" : "incorrect");
    });
  }

  // ---------- Export ----------
  function collectReportText() {
    var lines = [];
    lines.push("CHEMISTRY FOR SAFER STREETS");
    lines.push("NYC Daylighting: Color, Light Absorption, and Street-Surface Temperature");
    lines.push("=".repeat(60));
    lines.push("");
    lines.push("Name: " + (state.form.studentName || "") + "   Class: " + (state.form.studentClass || ""));
    lines.push("Date: " + (state.form.studentDate || "") + "   Partner(s): " + (state.form.studentPartner || ""));
    lines.push("");

    function block(title, keys) {
      lines.push("-".repeat(60));
      lines.push(title);
      lines.push("-".repeat(60));
      keys.forEach(function (k) {
        lines.push(k.label + ":");
        lines.push((state.form[k.key] || "").toString() || "(no response)");
        lines.push("");
      });
    }

    block("PART 1 — PRE-LAB THINKING", [
      { key: "q1_1", label: "1. Particles when temperature increases" },
      { key: "q1_2", label: "2. Why a black surface appears black" },
      { key: "q1_3", label: "3. Prediction: greatest temperature increase" },
      { key: "q1_4", label: "4. Prediction: greatest visibility" },
      { key: "q1_5", label: "5. Why control material and distance" }
    ]);

    block("PART 2 — EXPERIMENTAL DESIGN", [
      { key: "d_iv", label: "Independent variable" },
      { key: "d_dv", label: "Dependent variable(s)" },
      { key: "d_cv1", label: "Controlled variable 1" },
      { key: "d_cv2", label: "Controlled variable 2" },
      { key: "d_cv3", label: "Controlled variable 3" },
      { key: "d_control", label: "Control sample" }
    ]);
    lines.push("Hypothesis: If the surface color changes from " + (state.form.hyp_from || "____") +
      " to " + (state.form.hyp_to || "____") + ", then the temperature will " +
      (state.form.hyp_effect || "____") + " because " + (state.form.hyp_because || "____"));
    lines.push("");

    lines.push("-".repeat(60));
    lines.push("PART 3 — SIMULATION SETTINGS USED");
    lines.push("-".repeat(60));
    lines.push("Lamp-to-sample distance: " + state.sim.distance + " cm");
    lines.push("Lamp intensity: " + state.sim.power + " %");
    lines.push("Starting temperature: " + state.sim.ambient + " °C");
    lines.push("");

    lines.push("-".repeat(60));
    lines.push("PART 4 — DATA COLLECTION (°C)");
    lines.push("-".repeat(60));
    var header = "Time(min)\t" + COLORS.map(function (c) { return c.label; }).join("\t");
    lines.push(header);
    TIMES.forEach(function (t, idx) {
      var row = [t];
      COLORS.forEach(function (c) {
        var readings = state.sim.readings[c.key] || [];
        row.push(readings[idx] !== undefined ? readings[idx] : "");
      });
      lines.push(row.join("\t"));
    });
    lines.push("");
    lines.push("Surface\tInitial T\tFinal T\tΔT (entered)\tVisibility\tRank");
    COLORS.forEach(function (c) {
      var vals = getSurfaceInitialFinal(c.key);
      lines.push([
        c.label,
        vals.initial !== undefined ? vals.initial : "",
        vals.final !== undefined ? vals.final : "",
        state.form["delta_" + c.key] || "",
        state.sim.visibility[c.key] || "",
        state.form["rank_" + c.key] || ""
      ].join("\t"));
    });
    lines.push("");

    lines.push("-".repeat(60));
    lines.push("PART 5 — GRAPH");
    lines.push("-".repeat(60));
    lines.push("Graph title: " + (state.form.graphTitle || ""));
    lines.push("Graph key description: " + (state.form.graphKey || ""));
    lines.push("(See the on-screen chart or printed PDF for the plotted graph.)");
    lines.push("");

    block("PART 6 — ANALYZE THE EVIDENCE", [
      { key: "q6_1", label: "1. Greatest temperature change" },
      { key: "q6_2", label: "2. Smallest temperature change" },
      { key: "q6_3", label: "3. Overall relationship: color vs. temperature change" },
      { key: "q6_4", label: "4. Highest visibility vs. coolest" },
      { key: "q6_5", label: "5. Why darker surfaces reach higher temperatures" },
      { key: "q6_6", label: "6. Why two colors might produce similar temperatures" }
    ]);

    block("PART 7 — VALIDITY, LIMITATIONS, TRADEOFFS", [
      { key: "q7_7", label: "7. Controlled variable and validity" },
      { key: "q7_8", label: "8. Source of uncertainty/error" },
      { key: "q7_9", label: "9. Improvement for reliability" },
      { key: "q7_10", label: "10. Classroom lamp vs. NYC sunlight" },
      { key: "q7_11", label: "11. Why lowest ΔT may not be best" },
      { key: "q7_12", label: "12. Consequence of repeated high temperatures" }
    ]);
    lines.push("Engineering Decision Matrix:");
    lines.push("Choice 1: " + (state.form.matrix1_color || "") + " | Visibility " + (state.form.matrix1_vis || "") +
      " | Low ΔT " + (state.form.matrix1_dt || "") + " | Durability " + (state.form.matrix1_dur || "") +
      " | Compatibility " + (state.form.matrix1_compat || "") + " | Decision: " + (state.form.matrix1_decision || ""));
    lines.push("Choice 2: " + (state.form.matrix2_color || "") + " | Visibility " + (state.form.matrix2_vis || "") +
      " | Low ΔT " + (state.form.matrix2_dt || "") + " | Durability " + (state.form.matrix2_dur || "") +
      " | Compatibility " + (state.form.matrix2_compat || "") + " | Decision: " + (state.form.matrix2_decision || ""));
    lines.push("");

    block("PART 8 — CLAIM-EVIDENCE-REASONING", [
      { key: "cer_claim", label: "Claim" },
      { key: "cer_evidence", label: "Evidence" },
      { key: "cer_reasoning", label: "Reasoning" }
    ]);

    lines.push("-".repeat(60));
    lines.push("PART 9 — REGENTS-STYLE PRACTICE");
    lines.push("-".repeat(60));
    lines.push("1. ΔT black = " + (state.form.r1_answer || "") + " °C");
    lines.push("2. ΔT yellow = " + (state.form.r2_answer || "") + " °C");
    lines.push("3. Best explanation choice: " + (state.form.r3_choice || ""));
    lines.push("4. Other design criterion: " + (state.form.r4_answer || ""));
    lines.push("");

    block("EXIT TICKET & REFLECTION", [
      { key: "exitTicket", label: "Exit ticket" },
      { key: "reflection", label: "Reflection: one improvement" }
    ]);

    lines.push("Completed: " + (state.form.completed ? "Yes (" + (state.form.completedAt || "") + ")" : "No"));

    return lines.join("\n");
  }

  function downloadReport() {
    var text = collectReportText();
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var namePart = (state.form.studentName || "student").replace(/[^a-z0-9]+/gi, "_");
    a.href = url;
    a.download = "NYC_Daylighting_Lab_" + namePart + ".txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ---------- Wiring ----------
  function bindSimControls() {
    document.getElementById("distanceSlider").addEventListener("input", function (e) {
      state.sim.distance = parseInt(e.target.value, 10);
      document.getElementById("distanceOut").textContent = state.sim.distance;
      saveState();
    });
    document.getElementById("powerSlider").addEventListener("input", function (e) {
      state.sim.power = parseInt(e.target.value, 10);
      document.getElementById("powerOut").textContent = state.sim.power;
      saveState();
    });
    document.getElementById("ambientSlider").addEventListener("input", function (e) {
      state.sim.ambient = parseInt(e.target.value, 10);
      document.getElementById("ambientOut").textContent = state.sim.ambient;
      saveState();
    });

    document.getElementById("confirmSetupBtn").addEventListener("click", function () {
      state.sim.phase = "confirmed";
      resetTrialReadings();
      afterDataChange();
      updateSimControlsUI();
    });

    document.getElementById("lampOnBtn").addEventListener("click", function () {
      state.sim.phase = "running";
      updateSimControlsUI();
      afterDataChange();
    });

    document.getElementById("recordBtn").addEventListener("click", function () {
      recordReading();
    });

    document.getElementById("fastForwardBtn").addEventListener("click", function () {
      while (state.sim.currentIndex < TIMES.length - 1) {
        recordReading();
      }
    });

    document.getElementById("lampOffBtn").addEventListener("click", function () {
      state.sim.phase = "done";
      updateSimControlsUI();
      saveState();
    });

    document.getElementById("newTrialBtn").addEventListener("click", function () {
      if (!confirm("Start a new trial? This clears your current temperature readings (written answers are kept).")) return;
      state.sim.phase = "setup";
      state.sim.currentIndex = 0;
      state.sim.readings = {};
      updateSimControlsUI();
      afterDataChange();
    });
  }

  function bindTopActions() {
    document.getElementById("jumpSelect").addEventListener("change", function (e) {
      var target = document.getElementById(e.target.value);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    [document.getElementById("printBtn"), document.getElementById("printBtn2")].forEach(function (btn) {
      btn.addEventListener("click", function () { window.print(); });
    });
    [document.getElementById("downloadBtn"), document.getElementById("downloadBtn2")].forEach(function (btn) {
      btn.addEventListener("click", downloadReport);
    });

    document.getElementById("resetBtn").addEventListener("click", function () {
      if (!confirm("Reset the entire lab? This clears all your answers and data. This cannot be undone.")) return;
      localStorage.removeItem(STORAGE_KEY);
      location.reload();
    });

    document.getElementById("checkDeltaBtn").addEventListener("click", checkDeltaValues);
  }

  function init() {
    loadState();
    if (!state.sim.readings || Object.keys(state.sim.readings).length === 0) {
      state.sim.readings = {};
    }
    applyFormStateToDom();
    renderSampleGrid();
    renderVisibilityGrid();
    updateSimControlsUI();
    renderDataTable();
    renderSummaryTable();
    renderSampleCalcs();
    drawChart();
    bindFormPersistence();
    bindSimControls();
    bindCheckButtons();
    bindTopActions();

    window.addEventListener("resize", function () {
      clearTimeout(window.__chartResizeT);
      window.__chartResizeT = setTimeout(drawChart, 150);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
