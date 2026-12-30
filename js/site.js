/* 모든 페이지 공통: 휴대폰 메뉴, config.js의 숫자·회사 정보를 화면에 채우기 */
(function () {
  "use strict";
  var C = window.CONFIG;

  function won(n) {
    return n % 10000 === 0
      ? (n / 10000).toLocaleString("ko-KR") + "만원"
      : n.toLocaleString("ko-KR") + "원";
  }
  function dateText(iso) {
    var p = iso.split("-").map(Number);
    return p[0] + "년 " + p[1] + "월 " + p[2] + "일";
  }
  window.SiteUtil = { won: won, dateText: dateText };

  var last = C.LIMITS[C.LIMITS.length - 1];
  var values = {
    noticeYear: C.NOTICE_YEAR + "년",
    price: won(C.PRICE_PER_PYEONG),
    sqm: C.SQM_PER_PYEONG + "㎡",
    max: won(last.max),
    minDate: dateText(C.LIMITS[0].from),
    allowance: won(C.ALLOWANCE_FIRST + C.ALLOWANCE_SECOND),
    allowance1: won(C.ALLOWANCE_FIRST),
    allowance2: won(C.ALLOWANCE_SECOND),
    workDays: C.ALLOWANCE_WORK_DAYS + "일",
    operatingDays: C.MIN_OPERATING_DAYS + "일",
    fields: C.CONSULTING_FIELDS + "개",
    fieldsMax: C.CONSULTING_MAX + "개",
    example10: won(Math.min(C.PRICE_PER_PYEONG * 10, last.max)),
    example15: won(Math.min(C.PRICE_PER_PYEONG * 15, last.max)),
    period: C.PRIVACY_PERIOD
  };
  Object.keys(C.COMPANY).forEach(function (k) { values["co_" + k] = C.COMPANY[k]; });

  document.querySelectorAll("[data-v]").forEach(function (el) {
    var v = values[el.dataset.v];
    if (v === undefined) return;
    el.textContent = v;
    // 전화·이메일은 실제 값이 들어가면 눌러서 연결되게 합니다.
    if (el.tagName === "A" && v.charAt(0) !== "[") {
      if (el.dataset.v === "co_tel") el.href = "tel:" + v.replace(/[^0-9+]/g, "");
      if (el.dataset.v === "co_email") el.href = "mailto:" + v;
    }
  });

  // 폐업일별 한도 표
  var body = document.getElementById("limitRows");
  if (body) {
    body.textContent = "";
    C.LIMITS.forEach(function (l) {
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      // 좁은 화면에서 날짜 중간이 끊기지 않게 두 덩어리로 나눕니다.
      (l.to ? [dateText(l.from) + " ~ ", dateText(l.to)] : [dateText(l.from) + " 이후"])
        .forEach(function (text) {
          var s = document.createElement("span");
          s.textContent = text;
          th.append(s, " ");
        });
      var td = document.createElement("td");
      td.textContent = "최대 " + won(l.max);
      tr.append(th, td);
      body.append(tr);
    });
  }

  // 휴대폰 메뉴
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("nav");
  function setMenu(open) {
    nav.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "닫기" : "메뉴";
  }
  btn.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); btn.focus(); }
  });
})();
