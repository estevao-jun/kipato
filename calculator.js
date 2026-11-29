(function () {
  "use strict";

  let R = KIPATO_RATES;
  const $ = (id) => document.getElementById(id);

  const currencyConfig = {
    KES: { locale: "en-KE", symbol: "KSh", perKes: 1 },
    USD: { locale: "en-US", symbol: "US$", perKes: 1 / 129 },
    EUR: { locale: "en-IE", symbol: "€", perKes: 1 / 140 },
    GBP: { locale: "en-GB", symbol: "£", perKes: 1 / 164 },
    TZS: { locale: "en-TZ", symbol: "TSh", perKes: 19.5 },
    UGX: { locale: "en-UG", symbol: "USh", perKes: 33.5 }
  };

  let currentCurrency = "KES";

  const moneyFormat = new Intl.NumberFormat("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const kes = (n) => {
    const currency = currencyConfig[currentCurrency] || currencyConfig.KES;
    const converted = n * currency.perKes;
    const formatter = new Intl.NumberFormat(currency.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return currency.symbol + " " + formatter.format(converted);
  };

  const whole = (n) => n.toLocaleString("en-US");

  const form = $("calc-form");
  const grossInput = $("gross");
  const insuranceInput = $("insurance");
  const pensionInput = $("pension");
  const loanPrincipalInput = $("loan-principal");
  const loanRateInput = $("loan-rate");
  const loanYearsInput = $("loan-years");
  const helbBalanceInput = $("helb-balance");
  const helbMonthlyInput = $("helb-monthly");
  const mpesaAmountInput = $("mpesa-amount");
  const mpesaTypeInput = $("mpesa-type");
  const allowancesInput = $("allowances");
  const employerNssfInput = $("employer-nssf");

  // ========== 1. THE CALCULATION (all figures monthly) ==========
  function calculate(gross, insurance, other) {
    const allowances = allowancesInput ? readNumber(allowancesInput) : 0;
    gross += allowances;

    const nssf = R.nssf.rate * Math.min(gross, R.nssf.upperLimit);
    const shif = Math.max(gross * R.shif.rate, R.shif.minimum);
    const housing = gross * R.housingLevy.rate;

    // NSSF, SHIF and the housing levy are taken off before PAYE
    const taxable = Math.max(0, gross - nssf - shif - housing);

    const payeBands = [];
    let bandLower = 0;
    for (const band of R.payeBands) {
      if (taxable > bandLower) {
        const chargeable = Math.max(0, Math.min(taxable, band.upTo) - bandLower);
        if (chargeable > 0) {
          payeBands.push({ lower: bandLower, upper: band.upTo, rate: band.rate, chargeable, tax: chargeable * band.rate });
        }
      }
      bandLower = band.upTo;
    }

    let tax = 0;
    for (const band of payeBands) tax += band.tax;

    const insuranceRelief = Math.min(
      insurance * R.insuranceRelief.rate,
      R.insuranceRelief.maxPerMonth
    );
    const paye = Math.max(0, tax - R.personalRelief - insuranceRelief);
    const net = gross - nssf - shif - housing - paye - insurance - other;
    const employerNssf = employerNssfInput ? readNumber(employerNssfInput) : 0;
    const employerCost = gross + employerNssf;

    return { gross, nssf, shif, housing, paye, other: insurance + other, net, taxable, payeBands, employerNssf, employerCost };
  }

  // ========== 2. READING AND FORMATTING INPUT ==========
  function readNumber(input) {
    return Number(input.value.replace(/,/g, "")) || 0;
  }

  // Adds commas while typing and keeps the cursor in the right place
  function formatField(input) {
    const digitsBefore = input.value
      .slice(0, input.selectionStart)
      .replace(/\D/g, "").length;
    const digits = input.value.replace(/\D/g, "").slice(0, 10);

    input.value = digits ? Number(digits).toLocaleString("en-US") : "";

    let count = 0;
    let pos = 0;
    while (pos < input.value.length && count < digitsBefore) {
      if (/\d/.test(input.value[pos])) count++;
      pos++;
    }
    input.setSelectionRange(pos, pos);
  }

  // ========== 3. SHOWING THE PAYSLIP ==========
  const emptyState = $("payslip-empty");
  const body = $("payslip-body");
  const splitBar = $("split-bar");

  function showEmpty() {
    emptyState.hidden = false;
    body.hidden = true;
    $("payslip-actions").hidden = true;
  }

  function setError(message) {
    $("gross-error").textContent = message;
    grossInput.classList.toggle("invalid", Boolean(message));
    grossInput.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function drawSplitBar(result) {
    const parts = [
      ["s-net", "Take-home", result.net],
      ["s-nssf", "NSSF", result.nssf],
      ["s-shif", "SHIF", result.shif],
      ["s-housing", "Housing levy", result.housing],
      ["s-paye", "PAYE", result.paye],
      ["s-other", "Other deductions", result.other]
    ];

    splitBar.textContent = "";
    parts.forEach(([cls, label, value]) => {
      if (value <= 0) return;
      const piece = document.createElement("span");
      piece.className = cls;
      piece.style.width = (value / result.gross) * 100 + "%";
      piece.title = label;
      splitBar.appendChild(piece);
    });

    const kept = Math.round((result.net / result.gross) * 100);
    $("split-note").textContent =
      "You keep about KSh " + kept + " of every KSh 100 you earn.";
  }

  function render(showErrors) {
    const yearly = form.elements.period.value === "yearly";
    const factor = yearly ? 12 : 1;

    $("payslip-period").textContent = yearly ? "Yearly" : "Monthly";

    const entered = readNumber(grossInput);

    if (grossInput.value === "") {
      setError(showErrors ? "Enter your gross salary." : "");
      showEmpty();
      return;
    }

    const gross = entered / factor;
    if (gross < 1000) {
      setError(showErrors ? "Enter at least KSh 1,000 a month." : "");
      showEmpty();
      return;
    }

    const result = calculate(gross, readNumber(insuranceInput), readNumber(pensionInput));

    if (result.net < 0) {
      setError(showErrors ? "Your deductions are higher than your pay. Check the amounts." : "");
      showEmpty();
      return;
    }

    setError("");

    $("out-gross").textContent = kes(result.gross * factor);
    $("out-nssf").textContent = "- " + kes(result.nssf * factor);
    $("out-shif").textContent = "- " + kes(result.shif * factor);
    $("out-housing").textContent = "- " + kes(result.housing * factor);
    $("out-paye").textContent = "- " + kes(result.paye * factor);
    $("out-net").textContent = kes(result.net * factor);

    $("row-other").hidden = result.other === 0;
    $("out-other").textContent = "- " + kes(result.other * factor);

    $("row-employer").hidden = result.employerNssf === 0;
    $("out-employer-cost").textContent = kes(result.employerCost * factor);

    // Render PAYE band breakdown
    const payeBandLines = $("paye-band-lines");
    payeBandLines.textContent = "";

    result.payeBands.forEach((band) => {
      const row = document.createElement("div");
      row.className = "paye-band-line";

      const bandLabel = band.upper === Infinity
        ? "Above " + kes(band.lower)
        : kes(band.lower) + " to " + kes(band.upper);

      row.innerHTML = `<span>${bandLabel}<small>${Number((band.rate * 100).toFixed(2))}% · Taxable: ${kes(band.chargeable)}</small></span><strong>${kes(band.tax)}</strong>`;
      payeBandLines.appendChild(row);
    });

    drawSplitBar(result);

    const history = JSON.parse(localStorage.getItem("kipato-history") || "[]");
    const historyItem = {
      gross: result.gross * factor,
      net: result.net * factor,
      period: yearly ? "Yearly" : "Monthly",
      date: new Date().toISOString()
    };
    if (!history.some((item) => item.gross === historyItem.gross && item.period === historyItem.period)) {
      history.unshift(historyItem);
      localStorage.setItem("kipato-history", JSON.stringify(history.slice(0, 5)));
      renderSalaryHistory();
    }

    emptyState.hidden = true;
    body.hidden = false;
    $("payslip-actions").hidden = false;
  }

  // ========== 4. EVENTS ==========
  [grossInput, insuranceInput, pensionInput, allowancesInput, employerNssfInput].forEach((input) => {
    input.addEventListener("input", () => {
      formatField(input);
      render(false);
    });
  });

  form.querySelectorAll('input[name="period"]').forEach((radio) => {
    radio.addEventListener("change", () => render(false));
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    render(true);

    // On phones the payslip is below the form, so bring it into view
    if (!body.hidden && window.matchMedia("(max-width: 860px)").matches) {
      $("payslip-title").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  form.addEventListener("reset", () => {
    setTimeout(() => {
      setError("");
      render(false);
    }, 0);
  });

  // ========== 5. RATES SECTION (built from rates.js) ==========
  function makeTable(headings, rows) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";

    const table = document.createElement("table");
    table.className = "rates-table";

    const head = table.createTHead().insertRow();
    headings.forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      head.appendChild(th);
    });

    const tbody = table.createTBody();
    rows.forEach((row) => {
      const tr = tbody.insertRow();
      row.forEach((text) => {
        tr.insertCell().textContent = text;
      });
    });

    wrap.appendChild(table);
    return wrap;
  }

  function makeGroup(title, note, table) {
    const group = document.createElement("div");
    group.className = "rate-group";

    const h3 = document.createElement("h3");
    h3.textContent = title;
    group.appendChild(h3);

    if (note) {
      const p = document.createElement("p");
      p.textContent = note;
      group.appendChild(p);
    }

    group.appendChild(table);
    return group;
  }

  function renderRates() {
    const container = $("rates-content");
    const pct = (n) => Number((n * 100).toFixed(2)) + "%";

    // PAYE bands
    let lower = 0;
    const bandRows = R.payeBands.map((band) => {
      const label = band.upTo === Infinity
        ? "Above KSh " + whole(lower)
        : lower === 0
          ? "First KSh " + whole(band.upTo)
          : "KSh " + whole(lower + 1) + " to KSh " + whole(band.upTo);
      lower = band.upTo;
      return [label, pct(band.rate)];
    });

    container.appendChild(makeGroup(
      "PAYE bands (monthly taxable pay)",
      "Taxable pay is your gross salary minus NSSF, SHIF and the housing levy.",
      makeTable(["Taxable pay", "Rate"], bandRows)
    ));

    // Statutory deductions
    const maxNssf = R.nssf.rate * R.nssf.upperLimit;
    container.appendChild(makeGroup(
      "Deductions from your pay",
      "",
      makeTable(["Deduction", "How it works"], [
        ["NSSF", pct(R.nssf.rate) + " of pay up to KSh " + whole(R.nssf.upperLimit) + " (maximum KSh " + whole(maxNssf) + ")"],
        ["SHIF", pct(R.shif.rate) + " of gross pay, minimum KSh " + whole(R.shif.minimum)],
        ["Housing levy", pct(R.housingLevy.rate) + " of gross pay"]
      ])
    ));

    // Reliefs
    container.appendChild(makeGroup(
      "Tax reliefs",
      "Reliefs reduce the tax you owe, not your taxable pay.",
      makeTable(["Relief", "Amount"], [
        ["Personal relief", "KSh " + whole(R.personalRelief) + " a month"],
        ["Insurance relief", pct(R.insuranceRelief.rate) + " of premiums, up to KSh " + whole(R.insuranceRelief.maxPerMonth) + " a month"]
      ])
    ));

    // Date of the last rate check
    const time = $("rates-updated");
    const date = new Date(R.lastChecked + "T00:00:00");
    time.dateTime = R.lastChecked;
    time.textContent = date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  renderRates();
  render(false);

  // ========== 6. TOOLS SECTION (loan, HELB, M-Pesa, KCSE/CBC) ==========
  function toolNumber(input) {
    return Number(String(input.value).replace(/,/g, "")) || 0;
  }

  function formatToolMoney(value) {
    return moneyFormat.format(value);
  }

  const kcseSubjects = [
    "English", "Kiswahili", "Mathematics", "Biology", "Chemistry", "Physics",
    "Agriculture", "Computer Studies", "History and Government", "Geography",
    "Christian Religious Education", "Islamic Religious Education", "Hindu Religious Education",
    "Business Studies", "Home Science", "Art and Design", "Music",
    "French", "German", "Arabic", "Kenyan Sign Language",
    "Drawing and Design", "Aviation Technology", "Building Construction",
    "Woodwork", "Metalwork", "Electricity", "Power Mechanics", "Auto Mechanics",
    "General Science", "Physical Education", "Media Technology"
  ];

  const cbcSubjects = [
    "English", "Kiswahili", "Mathematics", "Integrated Science", "Pre-technical and Pre-career",
    "Social Studies", "Christian Religious Education", "Islamic Religious Education",
    "Hindu Religious Education", "Agriculture", "Home Science", "Business Studies",
    "Information and Communication Technology", "Visual Arts", "Performing Arts",
    "Physical and Health Education", "Life Skills", "Health Education",
    "Environmental Activities", "Creative Arts", "Computer Science"
  ];

  const kcseGrades = ["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "E"];
  const kcseValues = { A: 12, "A-": 11, "B+": 10, B: 9, "B-": 8, "C+": 7, C: 6, "C-": 5, "D+": 4, D: 3, "D-": 2, E: 1 };
  const cbcLevels = ["Exceeding expectation", "Meeting expectation", "Approaching expectation", "Below expectation"];
  const cbcValues = [4, 3, 2, 1];

  let curriculum = "kcse";

  function makeSubjectRow(container, subjects, type, index) {
    const row = document.createElement("div");
    row.className = "subject-row";

    const subjectWrap = document.createElement("div");
    subjectWrap.className = "subject-select-wrap";
    const subjectLabel = document.createElement("label");
    subjectLabel.textContent = type === "kcse" ? "Subject " + (index + 1) : "Learning area " + (index + 1);

    const subjectSelect = document.createElement("select");
    subjectSelect.className = "subject-name";
    subjectSelect.appendChild(new Option("Choose subject", ""));
    subjects.forEach((subject) => subjectSelect.appendChild(new Option(subject, subject)));

    subjectWrap.append(subjectLabel, subjectSelect);

    const gradeWrap = document.createElement("div");
    gradeWrap.className = "grade-select-wrap";
    const gradeLabel = document.createElement("label");
    gradeLabel.textContent = type === "kcse" ? "Grade" : "Level";

    const gradeSelect = document.createElement("select");
    gradeSelect.className = "subject-grade";
    gradeSelect.appendChild(new Option(type === "kcse" ? "Choose grade" : "Choose level", ""));

    const grades = type === "kcse" ? kcseGrades : cbcLevels;
    grades.forEach((grade) => gradeSelect.appendChild(new Option(grade, grade)));

    gradeWrap.append(gradeLabel, gradeSelect);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-subject";
    remove.setAttribute("aria-label", "Remove subject");
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      row.remove();
      renumberRows(container, type);
    });

    row.append(subjectWrap, gradeWrap, remove);
    container.appendChild(row);
  }

  function renumberRows(container, type) {
    container.querySelectorAll(".subject-row").forEach((row, index) => {
      row.querySelector("label").textContent = type === "kcse" ? "Subject " + (index + 1) : "Learning area " + (index + 1);
    });
  }

  document.querySelectorAll("[data-calculator]").forEach((button) => {
    button.addEventListener("click", () => {
      const type = button.dataset.calculator;

      if (type === "loan") {
        const principal = toolNumber(loanPrincipalInput);
        const annualRate = toolNumber(loanRateInput) / 100;
        const years = toolNumber(loanYearsInput);
        const months = years * 12;
        if (principal <= 0 || months <= 0) {
          $("loan-result").textContent = "Please enter valid loan details.";
          return;
        }
        const monthlyRate = annualRate / 12;
        const payment = monthlyRate === 0
          ? principal / months
          : principal * monthlyRate * Math.pow(1 + monthlyRate, months) / (Math.pow(1 + monthlyRate, months) - 1);
        $("loan-result").textContent = "Monthly: " + formatToolMoney(payment) + " | Total: " + formatToolMoney(payment * months);
      }

      if (type === "helb") {
        const balance = toolNumber(helbBalanceInput);
        const monthly = toolNumber(helbMonthlyInput);
        if (balance <= 0 || monthly <= 0) {
          $("helb-result").textContent = "Please enter a valid balance and repayment.";
          return;
        }
        const months = Math.ceil(balance / monthly);
        $("helb-result").textContent = "Estimated payoff: " + months + " months (about " + Math.ceil(months / 12) + " years)";
      }

      if (type === "mpesa") {
        const amount = toolNumber(mpesaAmountInput);
        if (amount <= 0) {
          $("mpesa-result").textContent = "Please enter a valid amount.";
          return;
        }
        const transaction = mpesaTypeInput.value;
        const tiers = transaction === "agent"
          ? [[100, 0], [500, 28], [2500, 38], [5000, 63], [10000, 86], [15000, 114], [20000, 119], [25000, 143], [50000, 171], [70000, 187], [150000, 216]]
          : [[100, 0], [500, 7], [1000, 13], [1500, 23], [2500, 23], [3500, 33], [5000, 40], [7500, 47], [10000, 52], [15000, 86], [20000, 114], [50000, 114], [150000, 114]];
        let fee = tiers[tiers.length - 1][1];
        for (const [limit, charge] of tiers) {
          if (amount <= limit) { fee = charge; break; }
        }
        $("mpesa-result").textContent = "Estimated fee: " + formatToolMoney(fee) + " | Amount after fee: " + formatToolMoney(amount - (transaction === "agent" ? fee : 0));
      }

      if (type === "kcse") {
        if (curriculum === "kcse") {
          const rows = $("kcse-subject-list").querySelectorAll(".subject-row");
          let total = 0;
          let completed = 0;
          rows.forEach((row) => {
            const subject = row.querySelector(".subject-name").value;
            const grade = row.querySelector(".subject-grade").value;
            if (subject && grade) {
              total += kcseValues[grade];
              completed++;
            }
          });
          if (!completed) {
            $("kcse-result").textContent = "Choose at least one subject and grade.";
            return;
          }
          $("kcse-result").textContent = "KCSE estimate: " + total + " points across " + completed + " subject" + (completed === 1 ? "" : "s") + " (maximum " + (completed * 12) + ").";
        } else {
          const rows = $("cbc-subject-list").querySelectorAll(".subject-row");
          let total = 0;
          let completed = 0;
          rows.forEach((row) => {
            const subject = row.querySelector(".subject-name").value;
            const level = row.querySelector(".subject-grade").value;
            if (subject && level) {
              total += cbcValues[cbcLevels.indexOf(level)];
              completed++;
            }
          });
          if (!completed) {
            $("kcse-result").textContent = "Choose at least one learning area and level.";
            return;
          }
          const average = total / completed;
          $("kcse-result").textContent = "CBC/CBE estimate: " + average.toFixed(2) + " out of 4 across " + completed + " learning area" + (completed === 1 ? "" : "s") + ".";
        }
      }
    });
  });

  const kcseList = $("kcse-subject-list");
  const cbcList = $("cbc-subject-list");
  ["Mathematics", "English", "Kiswahili", "Physics"].forEach((subject, index) => {
    makeSubjectRow(kcseList, kcseSubjects, "kcse", index);
    kcseList.lastElementChild.querySelector(".subject-name").value = subject;
  });
  ["Mathematics", "English", "Kiswahili", "Integrated Science"].forEach((subject, index) => {
    makeSubjectRow(cbcList, cbcSubjects, "cbc", index);
    cbcList.lastElementChild.querySelector(".subject-name").value = subject;
  });

  $("add-kcse-subject").addEventListener("click", () => makeSubjectRow(kcseList, kcseSubjects, "kcse", kcseList.children.length));
  $("add-cbc-subject").addEventListener("click", () => makeSubjectRow(cbcList, cbcSubjects, "cbc", cbcList.children.length));

  document.querySelectorAll(".curriculum-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      curriculum = tab.dataset.curriculum;
      document.querySelectorAll(".curriculum-tab").forEach((item) => {
        item.classList.toggle("active", item === tab);
        item.setAttribute("aria-selected", item === tab ? "true" : "false");
      });
      $("kcse-mode").hidden = curriculum !== "kcse";
      $("cbc-mode").hidden = curriculum !== "cbc";
      $("kcse-result").textContent = curriculum === "kcse" ? "Choose your KCSE grades." : "Choose your CBC/CBE proficiency levels.";
    });
  });

  [$("loan-principal"), $("helb-balance"), $("helb-monthly"), $("mpesa-amount")].forEach((input) => {
    input.addEventListener("input", () => formatField(input));
  });

  const pageLoader = $("page-loader");
  if (pageLoader) {
    let loaderHidden = false;
    const hideLoader = () => {
      if (loaderHidden) return;
      loaderHidden = true;
      window.setTimeout(() => pageLoader.classList.add("is-hidden"), 450);
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", hideLoader, { once: true });
    } else {
      hideLoader();
    }

    // Safety fallback so the website can never remain covered by the loader.
    window.setTimeout(hideLoader, 1400);
  }

  $("print-payslip").addEventListener("click", () => {
    if ($("payslip-body").hidden) return;
    $("print-tax-year").textContent = $("tax-year").selectedOptions[0].textContent;
    $("print-date").textContent = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    window.print();
  });

  const themeToggle = $("theme-toggle");
  const savedTheme = localStorage.getItem("kipato-theme") || "dark";
  document.documentElement.dataset.theme = savedTheme;
  if (themeToggle) {
    themeToggle.textContent = savedTheme === "dark" ? "☀" : "☾";
    themeToggle.setAttribute("aria-label", savedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    themeToggle.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("kipato-theme", next);
      themeToggle.textContent = next === "dark" ? "☀" : "☾";
      themeToggle.setAttribute("aria-label", next === "dark" ? "Switch to light theme" : "Switch to dark theme");
    });
  }

  const savedCurrency = localStorage.getItem("kipato-currency") || "KES";
  $("display-currency").value = savedCurrency;
  currentCurrency = savedCurrency;
  $("display-currency").addEventListener("change", (event) => {
    document.documentElement.dataset.currency = event.target.value;
    currentCurrency = event.target.value;
    localStorage.setItem("kipato-currency", event.target.value);
    render(false);
  });

  $("share-calculation").addEventListener("click", async () => {
    const salary = grossInput.value.replace(/,/g, "");
    const url = new URL(window.location.href);
    if (salary) url.searchParams.set("gross", salary);
    url.searchParams.set("period", form.elements.period.value);
    try {
      await navigator.clipboard.writeText(url.toString());
      $("share-calculation").textContent = "✓";
      window.setTimeout(() => $("share-calculation").textContent = "↗", 1400);
    } catch (_) {
      window.prompt("Copy this calculator link:", url.toString());
    }
  });

  $("share-whatsapp").addEventListener("click", () => {
    const text = "My Kipato net-pay estimate is " + $("out-net").textContent;
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
  });

  $("share-native").addEventListener("click", async () => {
    const text = "My Kipato net-pay estimate is " + $("out-net").textContent;
    if (navigator.share) await navigator.share({ title: "Kipato net pay", text, url: window.location.href });
    else await navigator.clipboard.writeText(text + " " + window.location.href);
  });

  $("download-csv").addEventListener("click", () => {
    const rows = [
      ["Item", "Amount"],
      ["Gross pay", $("out-gross").textContent],
      ["NSSF", $("out-nssf").textContent],
      ["SHIF", $("out-shif").textContent],
      ["Housing levy", $("out-housing").textContent],
      ["PAYE", $("out-paye").textContent],
      ["Net pay", $("out-net").textContent]
    ];

    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "kipato-payslip.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  });

  const search = $("calculator-search");
  if (search) {
    search.addEventListener("input", () => {
      const term = search.value.trim().toLowerCase();
      document.querySelectorAll(".tool-card").forEach((card) => {
        card.hidden = term !== "" && !card.textContent.toLowerCase().includes(term);
      });
    });
  }

  const sharedGross = new URLSearchParams(window.location.search).get("gross");
  const sharedPeriod = new URLSearchParams(window.location.search).get("period");
  if (sharedGross) {
    grossInput.value = Number(sharedGross).toLocaleString("en-US");
    render(false);
  }
  if (sharedPeriod === "yearly") {
    form.querySelector('input[value="yearly"]').checked = true;
    render(false);
  }

  const cookieBanner = $("cookie-banner");
  const analyticsChoice = localStorage.getItem("kipato-analytics");
  if (cookieBanner && !analyticsChoice) cookieBanner.hidden = false;
  $("analytics-enable").addEventListener("click", () => {
    localStorage.setItem("kipato-analytics", "enabled");
    cookieBanner.hidden = true;
  });
  $("analytics-disable").addEventListener("click", () => {
    localStorage.setItem("kipato-analytics", "disabled");
    cookieBanner.hidden = true;
  });

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    $("install-app").hidden = false;
  });
  $("install-app").addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    $("install-app").hidden = true;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }

  function renderSalaryHistory() {
    const list = $("salary-history-list");
    const history = JSON.parse(localStorage.getItem("kipato-history") || "[]");
    if (!history.length) {
      list.innerHTML = "<p>No saved calculations yet.</p>";
      return;
    }
    list.innerHTML = history.map((item) =>
      `<div class="history-item"><span>${item.period} · ${new Date(item.date).toLocaleDateString("en-GB")}</span><strong>Gross ${kes(item.gross)} · Net ${kes(item.net)}</strong></div>`
    ).join("");
  }

  renderSalaryHistory();

  document.querySelector('[data-calculator="transfer"]').addEventListener("click", () => {
    const amount = toolNumber($("transfer-amount"));
    const route = $("transfer-route").value;
    if (amount <= 0) {
      $("transfer-result").textContent = "Please enter a valid transfer amount.";
      return;
    }
    const fee = route === "bank" ? Math.min(200, Math.max(15, amount * 0.002))
      : route === "pesalink" ? Math.min(120, Math.max(10, amount * 0.001))
        : Math.min(300, Math.max(0, amount * 0.007));
    $("transfer-result").textContent = "Estimated fee: " + formatToolMoney(fee) + " | Total: " + formatToolMoney(amount + fee);
  });

  window.addEventListener("error", (event) => {
    const reports = JSON.parse(localStorage.getItem("kipato-error-reports") || "[]");
    reports.unshift({ message: event.message, page: window.location.pathname, date: new Date().toISOString() });
    localStorage.setItem("kipato-error-reports", JSON.stringify(reports.slice(0, 10)));
  });

  $("tax-year").addEventListener("change", (event) => {
    const year = event.target.value;
    if (KIPATO_RATES_BY_YEAR && KIPATO_RATES_BY_YEAR[year]) {
      document.documentElement.dataset.taxYear = year;
      $("payslip-period").dataset.taxYear = year;
      localStorage.setItem("kipato-tax-year", year);
      R = year === "2026" ? KIPATO_RATES : { ...KIPATO_RATES, ...KIPATO_RATES_BY_YEAR[year] };
      render(false);
    }
  });

  const savedTaxYear = localStorage.getItem("kipato-tax-year") || "2026";
  $("tax-year").value = savedTaxYear;

  async function refreshExchangeRates() {
    try {
      const response = await fetch("https://api.frankfurter.app/latest?from=KES");
      if (!response.ok) throw new Error("Rate service unavailable");
      const data = await response.json();
      if (data.rates) {
        Object.keys(data.rates).forEach((code) => {
          if (currencyConfig[code]) currencyConfig[code].perKes = data.rates[code];
        });
        localStorage.setItem("kipato-rates-date", data.date || new Date().toISOString().slice(0, 10));
        render(false);
      }
    } catch (_) {
      // Fixed fallback rates remain active for offline use.
    }
  }

  refreshExchangeRates();
})();

