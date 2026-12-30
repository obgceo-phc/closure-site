/* 폐업지원금 계산기. 숫자는 모두 config.js에서 가져옵니다. */
(function () {
  "use strict";
  var C = window.CONFIG, U = window.SiteUtil;

  /* 계산만 하는 부분 */
  function calculate(input) {
    var pyeong = input.unit === "sqm" ? input.area / C.SQM_PER_PYEONG : input.area;
    pyeong = Math.round(pyeong * 1e6) / 1e6; // 소수점 계산 오차 제거

    var limit = C.LIMITS.find(function (l) {
      return input.date >= l.from && (!l.to || input.date <= l.to);
    });
    if (!limit) return { eligible: false, pyeong: pyeong };

    var byArea = Math.floor(Math.round(pyeong * C.PRICE_PER_PYEONG * 100) / 100);
    var amounts = [byArea, limit.max];
    if (input.cost !== null) amounts.push(input.cost);
    var demolition = Math.min.apply(null, amounts);
    var allowance = input.rejob ? C.ALLOWANCE_FIRST + C.ALLOWANCE_SECOND : 0;

    return {
      eligible: true, pyeong: pyeong, byArea: byArea, cap: limit.max, cost: input.cost,
      demolition: demolition, allowance: allowance, total: demolition + allowance,
      reason: demolition === input.cost && input.cost < Math.min(byArea, limit.max) ? "cost"
            : byArea > limit.max ? "cap" : "area"
    };
  }
  window.calculateSupport = calculate;

  /* 바닥 그림: 한 칸이 1평. 칸 수 = 가장 큰 한도 ÷ 단가 */
  var maxCap = Math.max.apply(null, C.LIMITS.map(function (l) { return l.max; }));
  var tileCount = Math.round(maxCap / C.PRICE_PER_PYEONG);

  function drawFloor(el, pyeong, capTiles) {
    el.textContent = "";
    for (var i = 0; i < tileCount; i++) {
      var t = document.createElement("i");
      var part = Math.max(0, Math.min(1, pyeong - i));
      if (part > 0) {
        t.className = i < capTiles ? "on" : "over";
        t.style.setProperty("--part", part * 100 + "%");
      }
      el.append(t);
    }
  }
  var hero = document.getElementById("heroFloor");
  if (hero) drawFloor(hero, 15, tileCount);

  var form = document.getElementById("calcForm");
  if (!form) return;
  var floor = document.getElementById("calcFloor");
  var out = document.getElementById("calcResult");
  var hint = document.getElementById("areaHint");
  var err = document.getElementById("calcError");
  var shown = false;
  drawFloor(floor, 0, tileCount);

  function round1(n) { return Math.round(n * 10) / 10; }

  function read() {
    var cost = form.cost.value.replace(/[^0-9]/g, "");
    return {
      area: parseFloat(form.area.value),
      unit: form.unit.value,
      date: form.date.value,
      cost: cost === "" ? null : Number(cost),
      rejob: form.rejob.value === "yes"
    };
  }

  function row(label, value) {
    var d = document.createElement("div");
    var dt = document.createElement("dt"); dt.textContent = label;
    var dd = document.createElement("dd"); dd.textContent = value;
    d.append(dt, dd);
    return d;
  }

  function render(r, input) {
    var set = function (id, text) { document.getElementById(id).textContent = text; };
    var list = document.getElementById("resultRows");
    list.textContent = "";

    if (!r.eligible) {
      set("resultTotal", "지원 대상 기간이 아닙니다");
      set("resultReason", C.NOTICE_YEAR + "년 공고는 " + U.dateText(C.LIMITS[0].from) +
        " 이후에 폐업한 경우를 대상으로 합니다. 폐업일을 다시 확인해 주세요.");
      return;
    }
    set("resultTotal", (input.rejob ? "최대 " : "") + U.won(r.total));
    set("resultReason", {
      area: "평수로 계산한 금액이 적용되었습니다.",
      cap: "평수로 계산한 금액이 한도를 넘어, 한도 금액이 적용되었습니다.",
      cost: "실제 철거비가 가장 작아, 실제 철거비가 적용되었습니다."
    }[r.reason]);

    list.append(row("평수 계산 (" + round1(r.pyeong) + "평 × " + U.won(C.PRICE_PER_PYEONG) + ")", U.won(r.byArea)));
    list.append(row("폐업일 기준 한도", U.won(r.cap)));
    if (r.cost !== null) list.append(row("실제 철거비", U.won(r.cost)));
    var main = row("점포철거비", U.won(r.demolition)); main.className = "strong";
    list.append(main);
    if (input.rejob) {
      var a = row("전직장려수당", "최대 " + U.won(r.allowance)); a.className = "strong";
      list.append(a);
      list.append(row("1차, 취업 심화교육 수료 후", U.won(C.ALLOWANCE_FIRST)));
      list.append(row("2차, 취업 후 " + C.ALLOWANCE_WORK_DAYS + "일 이상 근무", U.won(C.ALLOWANCE_SECOND)));
    }
  }

  function preview() {
    var input = read();
    var ok = input.area > 0;
    var pyeong = ok ? (input.unit === "sqm" ? input.area / C.SQM_PER_PYEONG : input.area) : 0;
    hint.textContent = !ok ? "임대차계약서에 적힌 전용면적을 넣어 주세요."
      : input.unit === "sqm" ? "약 " + round1(pyeong) + "평입니다."
      : "약 " + round1(pyeong * C.SQM_PER_PYEONG) + "㎡입니다.";
    var r = ok && input.date ? calculate(input) : null;
    var cap = r && r.eligible ? r.cap : maxCap;
    drawFloor(floor, pyeong, Math.round(cap / C.PRICE_PER_PYEONG));
  }

  function validate(input) {
    if (!(input.area > 0)) return ["area", "점포 면적을 0보다 큰 숫자로 넣어 주세요."];
    if (!input.date) return ["date", "폐업일이나 폐업 예정일을 골라 주세요."];
    if (input.cost === 0) return ["cost", "실제 철거비를 모르면 빈칸으로 두세요."];
    return null;
  }

  function run() {
    var input = read();
    var bad = validate(input);
    ["area", "date", "cost"].forEach(function (n) { form[n].removeAttribute("aria-invalid"); });
    if (bad) {
      err.textContent = bad[1];
      form[bad[0]].setAttribute("aria-invalid", "true");
      out.hidden = true;
      return bad[0];
    }
    err.textContent = "";
    var r = calculate(input);
    render(r, input);
    out.hidden = false;
    // 신청서로 넘어가면 면적과 폐업일을 미리 채워 줍니다(이 브라우저 탭 안에서만 보관).
    try {
      sessionStorage.setItem("calc", JSON.stringify({ area: round1(r.pyeong), date: input.date }));
    } catch (e) { /* 저장이 막혀 있어도 계산은 됩니다 */ }
    return null;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var bad = run();
    shown = true;
    if (bad) { form[bad].focus(); return; }
    out.focus({ preventScroll: true });
    out.scrollIntoView({ block: "nearest" });
  });
  form.addEventListener("input", function (e) {
    if (e.target === form.cost) {
      var d = form.cost.value.replace(/[^0-9]/g, "");
      form.cost.value = d ? Number(d).toLocaleString("ko-KR") : "";
    }
    preview();
    if (shown) run(); // 한 번 계산한 뒤에는 고치는 대로 다시 계산
  });
  preview();
})();
