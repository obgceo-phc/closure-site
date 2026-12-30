/* 신청서 공통: 입력 확인 → 구글 시트로 전송 → 접수 완료 화면 */
(function () {
  "use strict";
  var C = window.CONFIG;

  function phoneFormat(v) {
    var d = v.replace(/[^0-9]/g, "");
    if (/^02/.test(d)) return d.replace(/^(02)(\d{3,4})(\d{4})$/, "$1-$2-$3");
    if (/^1\d{7}$/.test(d)) return d.replace(/^(\d{4})(\d{4})$/, "$1-$2");
    return d.replace(/^(\d{3,4}?)(\d{3,4})(\d{4})$/, "$1-$2-$3");
  }
  function validPhone(v, mobileOnly) {
    var d = v.replace(/[^0-9]/g, "");
    return mobileOnly ? /^01[016789]\d{7,8}$/.test(d) : /^(0\d{8,11}|1\d{7})$/.test(d);
  }

  function checkField(el) {
    var v = el.value.trim();
    if (el.type === "checkbox") return el.required && !el.checked ? "동의해 주셔야 접수할 수 있습니다." : "";
    if (el.validity.badInput) return "올바른 값을 넣어 주세요.";
    if (el.required && !v) return el.dataset.empty || "이 칸을 채워 주세요.";
    if (!v) return "";
    if (el.type === "tel" && !validPhone(v, el.hasAttribute("data-mobile"))) {
      return "번호를 다시 확인해 주세요. 예: 010-1234-5678";
    }
    if (el.type === "email" && !el.validity.valid) return "이메일 주소를 다시 확인해 주세요.";
    if (el.type === "number" && !(Number(v) > 0)) return "0보다 큰 숫자를 넣어 주세요.";
    return "";
  }

  function showError(el, msg) {
    var box = el.closest(".field, .consent");
    var p = box.querySelector(".error");
    if (!p) {
      p = document.createElement("p");
      p.className = "error";
      p.id = "err-" + (el.id || el.name);
      box.append(p);
    }
    p.textContent = msg;
    if (msg) {
      el.setAttribute("aria-invalid", "true");
      el.setAttribute("aria-errormessage", p.id);
    } else {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-errormessage");
    }
  }

  function setup(form) {
    var btn = form.querySelector("button[type=submit]");
    var status = form.querySelector(".form-status");
    var label = btn.textContent;
    var fields = Array.from(form.querySelectorAll("input, select, textarea"))
      .filter(function (el) { return !el.closest(".hp") && !el.closest(".checks"); });

    fields.forEach(function (el) {
      el.addEventListener("blur", function () {
        if (el.type === "tel") el.value = phoneFormat(el.value);
      });
      el.addEventListener(el.type === "checkbox" ? "change" : "input", function () {
        if (el.getAttribute("aria-invalid")) showError(el, checkField(el));
      });
    });

    function done() {
      var box = document.createElement("div");
      box.className = "done";
      box.tabIndex = -1;
      box.setAttribute("role", "status");
      var h = document.createElement("h2");
      h.textContent = "접수되었습니다. 담당자가 연락드리겠습니다";
      box.append(h);
      if (!form.hasAttribute("data-inline")) {
        var a = document.createElement("a");
        a.href = "index.html"; a.className = "btn btn-line"; a.textContent = "처음 화면으로";
        box.append(a);
        document.querySelectorAll("[data-hide-done]").forEach(function (el) { el.hidden = true; });
      }
      form.replaceWith(box);
      box.focus();
      box.scrollIntoView({ block: "center" });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var firstBad = null;
      fields.forEach(function (el) {
        if (el.type === "tel") el.value = phoneFormat(el.value);
        var msg = checkField(el);
        showError(el, msg);
        if (msg && !firstBad) firstBad = el;
      });
      if (firstBad) { status.textContent = "빠지거나 잘못된 칸이 있습니다."; firstBad.focus(); return; }

      if (form.elements.hp_check.value) { done(); return; } // 스팸 프로그램이 숨은 칸을 채운 경우

      if (!C.FORM_URL) {
        status.textContent = "신청서 접수를 준비하고 있어 아직 전송되지 않았습니다. 화면 아래의 연락처로 문의해 주세요.";
        return;
      }

      // 같은 이름의 체크박스는 "점포철거비, 세무"처럼 한 칸으로 합칩니다.
      var data = {};
      new FormData(form).forEach(function (v, k) {
        v = String(v).trim();
        data[k] = data[k] ? data[k] + ", " + v : v;
      });
      data.form_type = form.dataset.type;

      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 30000);
      btn.disabled = true;
      btn.textContent = "보내는 중…";
      status.textContent = "";

      fetch(C.FORM_URL, { method: "POST", body: new URLSearchParams(data), signal: ctrl.signal })
        .then(function (r) { return r.json(); })
        .then(function (r) {
          if (!r.ok) throw new Error(r.error || "저장 실패");
          done();
        })
        .catch(function () {
          status.textContent = "접수를 확인하지 못했습니다. 잠시 뒤 다시 보내 주세요. 적으신 내용은 그대로 남아 있습니다.";
          btn.disabled = false;
          btn.textContent = label;
        })
        .finally(function () { clearTimeout(timer); });
    });
  }
  document.querySelectorAll("form[data-type]").forEach(setup);

  // 계산기에서 넘어온 경우 면적과 폐업일 채우기
  var apply = document.querySelector('form[data-type="apply"]');
  if (apply) {
    try {
      var saved = JSON.parse(sessionStorage.getItem("calc"));
      if (saved) { apply.elements.area.value = saved.area; apply.elements.close_date.value = saved.date; }
    } catch (e) { /* 저장된 값이 없으면 빈칸 */ }
  }

  // 파트너 신청서: 철거업체 / 컨설턴트 전환
  var picks = document.querySelectorAll('input[name="partner_kind"]');
  if (picks.length) {
    var show = function (kind) {
      picks.forEach(function (p) { p.checked = p.value === kind; });
      document.getElementById("form-demolition").hidden = kind !== "demolition";
      document.getElementById("form-consultant").hidden = kind !== "consultant";
    };
    picks.forEach(function (p) { p.addEventListener("change", function () { show(p.value); }); });
    show(location.hash === "#consultant" ? "consultant" : "demolition");
  }
})();
