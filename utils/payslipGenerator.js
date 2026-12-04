
const fs = require("fs");
const path = require("path");
const { decrypt } = require("./encryption");

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DEFAULT_COMPANY = {
  name: "Traincape Technology",
  address:
    "Khandolia Plaza, 118/C, Dabri - Palam Rd, Vaishali Colony, Dashrath Puri, New Delhi, Delhi - 110045, India",
  website: "https://www.traincapetech.in",
};

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

/**
 * Safely decrypts an Employee PII field if encrypted, or returns plain text.
 */
const safeDecrypt = (val) => {
  if (!val || typeof val !== "string") return "";
  try {
    const dec = decrypt(val);
    return typeof dec === "string" ? dec.trim() : "";
  } catch (_) {
    return val.trim();
  }
};

/**
 * Formats a number in standard Indian currency format (e.g. 27,533.00).
 */
const formatINR = (num) => {
  const val = round2(num);
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

/**
 * Converts a numeric INR amount to Indian English words.
 * Example: 27533 -> "Twenty-Seven Thousand Five Hundred Thirty-Three Rupees Only"
 */
const numberToIndianWords = (amount) => {
  const num = round2(Math.abs(Number(amount) || 0));
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);

  if (rupees === 0 && paise === 0) {
    return "Zero Rupees Only";
  }

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (n) => {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o ? `${tens[t]}-${ones[o]}` : tens[t];
  };

  const threeDigits = (n) => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    const parts = [];
    if (h > 0) parts.push(`${ones[h]} Hundred`);
    if (rem > 0) parts.push(twoDigits(rem));
    return parts.join(" ");
  };

  const convertInt = (n) => {
    if (n === 0) return "";
    const parts = [];
    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;

    if (crore > 0) parts.push(`${convertInt(crore)} Crore`);
    if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
    if (n > 0) parts.push(threeDigits(n));

    return parts.join(" ");
  };

  const rupeePart = rupees > 0 ? `${convertInt(rupees)} Rupees` : "";
  const paisePart = paise > 0 ? `${twoDigits(paise)} Paise` : "";

  if (rupeePart && paisePart) {
    return `${rupeePart} and ${paisePart} Only`;
  }
  return `${rupeePart || paisePart} Only`;
};

const formatDateDOJ = (dateVal) => {
  if (!dateVal) return "N/A";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDays = (val) => {
  const n = round2(val);
  return Number.isInteger(n) ? String(n) : String(n);
};

/**
 * Extracts a clean PAN string (ignores file paths/URLs if panCard holds an upload path).
 */
const extractPanDisplay = (rawPan) => {
  const val = safeDecrypt(rawPan);
  if (!val) return "N/A";
  // Ignore uploaded file paths/URLs stored in panCard
  if (val.includes("/") || val.includes("\\") || val.startsWith("http")) {
    return "N/A";
  }
  return val.toUpperCase();
};

/**
 * Builds normalized, mathematically reconciled payslip data from a Payroll document
 * and/or dynamic overrides passed from the front-end payout form.
 */
const buildPayslipData = (payroll = {}, overrides = {}) => {
  const p = payroll && typeof payroll.toObject === "function" ? payroll.toObject() : payroll || {};
  const emp = p.employeeId && typeof p.employeeId === "object" ? p.employeeId : {};

  // 1. Company details
  const companyName = overrides.companyName || DEFAULT_COMPANY.name;
  const companyAddress = overrides.companyAddress || DEFAULT_COMPANY.address;
  const companyWebsite = overrides.companyWebsite || DEFAULT_COMPANY.website;

  // 2. Period
  const monthNum = Number(overrides.month || p.month || new Date().getMonth() + 1);
  const yearNum = Number(overrides.year || p.year || new Date().getFullYear());
  const monthName =
    overrides.monthName || MONTHS[Math.max(0, Math.min(11, monthNum - 1))] || "Month";

  // 3. Employee details
  const employeeName =
    overrides.employeeName ||
    (p.isCustomPayee ? p.customPayeeName : emp.fullName) ||
    "N/A";

  const employeeCode =
    overrides.employeeId ||
    overrides.employeeCode ||
    (p.isCustomPayee
      ? "CUSTOM"
      : emp.officialId ||
        (emp._id ? `TC-${emp._id.toString().slice(-6).toUpperCase()}` : "N/A"));

  const designation =
    overrides.designation ||
    (p.isCustomPayee
      ? "Consultant / Payee"
      : emp.role?.name || (typeof emp.role === "string" ? emp.role : "") || "N/A");

  const department =
    overrides.department ||
    (p.isCustomPayee
      ? "Custom Payout"
      : emp.department?.name ||
        (typeof emp.department === "string" ? emp.department : "") ||
        "N/A");

  const doj = overrides.doj
    ? formatDateDOJ(overrides.doj)
    : formatDateDOJ(emp.joiningDate);

  const panNumber = overrides.panNumber
    ? String(overrides.panNumber).trim().toUpperCase()
    : extractPanDisplay(emp.panNumber) !== "N/A"
      ? extractPanDisplay(emp.panNumber)
      : extractPanDisplay(emp.panCard);

  const bankAccountNumber = overrides.bankAccountNumber
    ? String(overrides.bankAccountNumber).trim()
    : safeDecrypt(emp.bankAccountNumber) || "N/A";

  const ifscCode = overrides.ifscCode
    ? String(overrides.ifscCode).trim().toUpperCase()
    : (emp.ifscCode && String(emp.ifscCode).trim().toUpperCase()) || "N/A";

  // 4. Attendance & LWP calculation (supports half-days like 0.5, 1.5, etc.)
  const workingDays = Number(overrides.workingDays ?? p.workingDays ?? 30) || 30;
  const halfDays = Number(overrides.halfDays ?? p.halfDays ?? 0) || 0;
  let daysPresent = Number(overrides.daysPresent ?? p.daysPresent ?? workingDays);
  if (Number.isNaN(daysPresent)) daysPresent = workingDays;

  const baseSalary = round2(overrides.baseSalary ?? p.baseSalary ?? 0);
  const perDayRate = workingDays > 0 ? baseSalary / workingDays : 0;

  let lwpDays = round2(Math.max(0, workingDays - daysPresent));
  // If halfDays was recorded separately while daysPresent still equals workingDays
  if (lwpDays === 0 && halfDays > 0) {
    lwpDays = round2(halfDays * 0.5);
    daysPresent = round2(Math.max(0, workingDays - lwpDays));
  }

  let lwpDeduction = 0;
  if (overrides.lwpDeduction !== undefined && overrides.lwpDeduction !== null) {
    lwpDeduction = round2(overrides.lwpDeduction);
  } else if (
    p.calculatedSalary !== undefined &&
    p.calculatedSalary !== null &&
    baseSalary > Number(p.calculatedSalary)
  ) {
    lwpDeduction = round2(baseSalary - Number(p.calculatedSalary));
  } else if (lwpDays > 0 && baseSalary > 0) {
    lwpDeduction = round2(perDayRate * lwpDays);
  }

  // Ensure LWP Days never shows 0 if an LWP deduction is actually applied
  if (lwpDeduction > 0 && lwpDays === 0 && perDayRate > 0) {
    lwpDays = round2(lwpDeduction / perDayRate);
    daysPresent = round2(Math.max(0, workingDays - lwpDays));
  }

  // 5. Earnings Breakdown (Standard Indian Corporate Structure)
  // Decompose baseSalary into Basic (50%), HRA (20%), Conveyance, Special Allowance (remainder)
  // so that the sum of earnings ALWAYS equals exact gross.
  const manualHra = round2(overrides.hra ?? p.hra ?? 0);
  const manualConveyance = round2(
    overrides.conveyanceAllowance ?? p.conveyanceAllowance ?? 0
  );
  const manualSpecial = round2(overrides.specialAllowance ?? p.specialAllowance ?? 0);
  const da = round2(overrides.da ?? p.da ?? 0);
  const medicalAllowance = round2(overrides.medicalAllowance ?? p.medicalAllowance ?? 0);
  const overtimeAmount = round2(overrides.overtimeAmount ?? p.overtimeAmount ?? 0);
  const reimbursements = round2(overrides.reimbursements ?? p.reimbursements ?? 0);
  const attendanceBonus = round2(overrides.attendanceBonus ?? p.attendanceBonus ?? 0);
  const festivalBonus = round2(overrides.festivalBonus ?? p.festivalBonus ?? 0);

  let basicSalary;
  let hra;
  let conveyanceAllowance;
  let specialAllowance;

  if (overrides.basicSalary !== undefined && overrides.basicSalary !== null) {
    // Explicit breakdown supplied dynamically by front-end
    basicSalary = round2(overrides.basicSalary);
    hra = round2(overrides.hra ?? baseSalary * 0.2);
    conveyanceAllowance = round2(
      overrides.conveyanceAllowance ?? Math.min(1600, baseSalary * 0.1)
    );
    specialAllowance =
      overrides.specialAllowance !== undefined
        ? round2(overrides.specialAllowance)
        : round2(Math.max(0, baseSalary - basicSalary - hra - conveyanceAllowance));
  } else {
    // Auto-derive standard Indian corporate breakdown from baseSalary + any manual allowances
    const autoBasic = round2(baseSalary * 0.5);
    const autoHra = round2(baseSalary * 0.2);
    const autoConveyance = round2(Math.min(1600, baseSalary * 0.1));
    const autoSpecial = round2(
      Math.max(0, baseSalary - autoBasic - autoHra - autoConveyance)
    );

    basicSalary = autoBasic;
    hra = round2(autoHra + manualHra);
    conveyanceAllowance = round2(autoConveyance + manualConveyance);
    specialAllowance = round2(autoSpecial + manualSpecial);
  }

  const earnings = [
    { label: "Basic Salary", amount: basicSalary },
    { label: "House Rent Allowance (HRA)", amount: hra },
    { label: "Conveyance Allowance", amount: conveyanceAllowance },
    { label: "Special Allowance", amount: specialAllowance },
  ];

  if (da > 0) earnings.push({ label: "Dearness Allowance (DA)", amount: da });
  if (medicalAllowance > 0)
    earnings.push({ label: "Medical Allowance", amount: medicalAllowance });
  if (overtimeAmount > 0)
    earnings.push({ label: "Overtime Allowance", amount: overtimeAmount });
  if (reimbursements > 0)
    earnings.push({ label: "Reimbursements", amount: reimbursements });
  if (attendanceBonus > 0)
    earnings.push({ label: "Attendance Bonus", amount: attendanceBonus });
  if (festivalBonus > 0)
    earnings.push({ label: "Festival Bonus", amount: festivalBonus });

  const totalEarnings = round2(earnings.reduce((sum, item) => sum + item.amount, 0));

  // 6. Deductions Breakdown (Always show LWP, Professional Tax, and TDS for bank/visa compliance)
  const professionalTax = round2(overrides.professionalTax ?? overrides.tax ?? p.tax ?? 0);
  const tds = round2(overrides.tds ?? p.tds ?? 0);
  const pf = round2(overrides.pf ?? p.pf ?? 0);
  const esi = round2(overrides.esi ?? p.esi ?? 0);
  const loan = round2(overrides.loan ?? p.loan ?? 0);
  const advanceDeduction = round2(
    overrides.advanceDeduction ?? p.advanceDeduction ?? 0
  );
  const otherDeductions = round2(overrides.other ?? p.other ?? 0);

  const lwpLabel =
    lwpDays > 0
      ? `Leave Without Pay (LWP - ${formatDays(lwpDays)} Day${lwpDays === 1 ? "" : "s"})`
      : "Leave Without Pay (LWP)";

  const deductions = [
    { label: lwpLabel, amount: lwpDeduction },
    { label: "Professional Tax (PT)", amount: professionalTax },
    { label: "Income Tax (TDS)", amount: tds },
  ];

  if (pf > 0) deductions.push({ label: "Provident Fund (PF)", amount: pf });
  if (esi > 0) deductions.push({ label: "ESI", amount: esi });
  if (loan > 0) deductions.push({ label: "Loan Recovery", amount: loan });
  if (advanceDeduction > 0)
    deductions.push({ label: "Salary Advance Deduction", amount: advanceDeduction });
  if (otherDeductions > 0)
    deductions.push({ label: "Other Deductions", amount: otherDeductions });

  const totalDeductions = round2(
    deductions.reduce((sum, item) => sum + item.amount, 0)
  );

  // 7. Summary & Exact Reconciliation
  const performanceBonus = round2(overrides.performanceBonus ?? p.performanceBonus ?? 0);
  const projectBonus = round2(overrides.projectBonus ?? p.projectBonus ?? 0);
  const totalIncentives =
    overrides.totalIncentives !== undefined
      ? round2(overrides.totalIncentives)
      : round2(performanceBonus + projectBonus);

  const netSalaryExclIncentives = round2(totalEarnings - totalDeductions);
  const totalNetPayable = round2(netSalaryExclIncentives + totalIncentives);
  const netPayInWords = numberToIndianWords(totalNetPayable);

  return {
    company: {
      name: companyName,
      address: companyAddress,
      website: companyWebsite,
    },
    period: {
      month: monthNum,
      monthName,
      year: yearNum,
      title: `Payslip for the Month of ${monthName} ${yearNum}`,
    },
    employee: {
      name: employeeName,
      employeeId: employeeCode,
      designation,
      department,
      doj,
      panNumber,
      bankAccountNumber,
      ifscCode,
      workingDays: formatDays(workingDays),
      daysPresent: formatDays(daysPresent),
      lwpDays: formatDays(lwpDays),
    },
    earnings,
    deductions,
    totals: {
      totalEarnings,
      totalDeductions,
      netSalaryExclIncentives,
      totalIncentives,
      totalNetPayable,
      netPayInWords,
    },
  };
};

/**
 * Renders a Bank/Visa-Compliant Indian Corporate Payslip PDF onto a PDFKit document.
 */
const renderPayslipPDF = (doc, data) => {
  const PRIMARY = "#1e3a8a"; // Corporate Navy
  const TEXT_DARK = "#0f172a"; // Slate 900
  const TEXT_MUTED = "#475569"; // Slate 600
  const BORDER = "#cbd5e1"; // Slate 300
  const LIGHT_BORDER = "#e2e8f0"; // Slate 200
  const ROW_ALT = "#f8fafc"; // Slate 50

  const MARGIN_LEFT = 36;
  const MARGIN_RIGHT = doc.page.width - 36;
  const CONTENT_WIDTH = MARGIN_RIGHT - MARGIN_LEFT;
  const BORDER_PAD = 18;

  // --- Outer Corporate Frame ---
  doc
    .rect(
      BORDER_PAD,
      BORDER_PAD,
      doc.page.width - BORDER_PAD * 2,
      doc.page.height - BORDER_PAD * 2
    )
    .lineWidth(1.5)
    .strokeColor(PRIMARY)
    .stroke();

  // --- 1. HEADER SECTION (Company Details) ---
  const logoPath = path.join(__dirname, "../assets/images/traincape-logo.jpg");
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, MARGIN_LEFT, 34, { height: 42 });
  } else {
    doc
      .fontSize(20)
      .font("Helvetica-Bold")
      .fillColor(PRIMARY)
      .text(data.company.name, MARGIN_LEFT, 40);
  }

  const headerRightWidth = 310;
  const headerRightX = MARGIN_RIGHT - headerRightWidth;

  doc
    .font("Helvetica-Bold")
    .fontSize(13)
    .fillColor(PRIMARY)
    .text(data.company.name, headerRightX, 32, {
      align: "right",
      width: headerRightWidth,
    });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(TEXT_MUTED)
    .text(data.company.address, headerRightX, 49, {
      align: "right",
      width: headerRightWidth,
      lineGap: 1.5,
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(PRIMARY)
    .text(`Website: ${data.company.website}`, headerRightX, 74, {
      align: "right",
      width: headerRightWidth,
    });

  // Header Divider
  const headerDividerY = 92;
  doc
    .moveTo(MARGIN_LEFT, headerDividerY)
    .lineTo(MARGIN_RIGHT, headerDividerY)
    .lineWidth(1.2)
    .strokeColor(PRIMARY)
    .stroke();

  // Title Banner
  const titleBoxY = headerDividerY + 10;
  doc
    .rect(MARGIN_LEFT, titleBoxY, CONTENT_WIDTH, 26)
    .fillAndStroke("#eff6ff", "#bfdbfe");

  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(PRIMARY)
    .text(data.period.title, MARGIN_LEFT, titleBoxY + 7, {
      align: "center",
      width: CONTENT_WIDTH,
    });

  // --- 2. EMPLOYEE DETAILS SECTION (2-Column Corporate Grid) ---
  const empTableY = titleBoxY + 36;
  const empRowH = 20;
  const halfW = CONTENT_WIDTH / 2;
  const labelW = 100;

  const empRows = [
    [
      { label: "Employee Name", value: data.employee.name },
      { label: "PAN Number", value: data.employee.panNumber },
    ],
    [
      { label: "Employee ID", value: data.employee.employeeId },
      { label: "Bank Account No.", value: data.employee.bankAccountNumber },
    ],
    [
      { label: "Designation", value: data.employee.designation },
      { label: "IFSC Code", value: data.employee.ifscCode },
    ],
    [
      { label: "Department", value: data.employee.department },
      {
        label: "Working Days",
        value: `${data.employee.workingDays}  |  Present: ${data.employee.daysPresent}`,
      },
    ],
    [
      { label: "Date of Joining", value: data.employee.doj },
      { label: "LWP Days", value: data.employee.lwpDays },
    ],
  ];

  // Section Subheader
  doc
    .rect(MARGIN_LEFT, empTableY, CONTENT_WIDTH, 20)
    .fillAndStroke(PRIMARY, PRIMARY);
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor("#ffffff")
    .text("EMPLOYEE DETAILS", MARGIN_LEFT + 10, empTableY + 6);

  let curY = empTableY + 20;

  empRows.forEach((pair, idx) => {
    const bg = idx % 2 === 0 ? "#ffffff" : ROW_ALT;
    doc
      .rect(MARGIN_LEFT, curY, CONTENT_WIDTH, empRowH)
      .fillAndStroke(bg, LIGHT_BORDER);

    // Vertical center divider
    doc
      .moveTo(MARGIN_LEFT + halfW, curY)
      .lineTo(MARGIN_LEFT + halfW, curY + empRowH)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();

    // Left cell
    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor(TEXT_MUTED)
      .text(`${pair[0].label}:`, MARGIN_LEFT + 8, curY + 6, { width: labelW });
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(TEXT_DARK)
      .text(String(pair[0].value), MARGIN_LEFT + 8 + labelW, curY + 6, {
        width: halfW - labelW - 14,
        ellipsis: true,
      });

    // Right cell
    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor(TEXT_MUTED)
      .text(`${pair[1].label}:`, MARGIN_LEFT + halfW + 8, curY + 6, {
        width: labelW,
      });
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(TEXT_DARK)
      .text(
        String(pair[1].value),
        MARGIN_LEFT + halfW + 8 + labelW,
        curY + 6,
        {
          width: halfW - labelW - 14,
          ellipsis: true,
        }
      );

    curY += empRowH;
  });

  // Outer border for Employee Grid
  doc
    .rect(MARGIN_LEFT, empTableY, CONTENT_WIDTH, curY - empTableY)
    .lineWidth(1)
    .strokeColor(BORDER)
    .stroke();

  // --- 3. EARNINGS & DEDUCTIONS TABLE (Two Columns) ---
  const salTableY = curY + 16;
  const salHeaderH = 22;
  const salRowH = 21;

  doc
    .rect(MARGIN_LEFT, salTableY, halfW, salHeaderH)
    .fillAndStroke(PRIMARY, PRIMARY);
  doc
    .rect(MARGIN_LEFT + halfW, salTableY, halfW, salHeaderH)
    .fillAndStroke(PRIMARY, PRIMARY);

  doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff");
  doc.text("EARNINGS", MARGIN_LEFT + 10, salTableY + 7);
  doc.text("AMOUNT (INR)", MARGIN_LEFT + halfW - 92, salTableY + 7, {
    width: 82,
    align: "right",
  });
  doc.text("DEDUCTIONS", MARGIN_LEFT + halfW + 10, salTableY + 7);
  doc.text("AMOUNT (INR)", MARGIN_RIGHT - 92, salTableY + 7, {
    width: 82,
    align: "right",
  });

  let rowY = salTableY + salHeaderH;
  const maxRows = Math.max(data.earnings.length, data.deductions.length, 4);

  for (let i = 0; i < maxRows; i++) {
    const e = data.earnings[i];
    const d = data.deductions[i];
    const bg = i % 2 === 0 ? "#ffffff" : ROW_ALT;

    doc
      .rect(MARGIN_LEFT, rowY, CONTENT_WIDTH, salRowH)
      .fillAndStroke(bg, LIGHT_BORDER);

    doc
      .moveTo(MARGIN_LEFT + halfW, rowY)
      .lineTo(MARGIN_LEFT + halfW, rowY + salRowH)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();

    if (e) {
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(TEXT_DARK)
        .text(e.label, MARGIN_LEFT + 10, rowY + 6, { width: halfW - 98 });
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor(TEXT_DARK)
        .text(formatINR(e.amount), MARGIN_LEFT + halfW - 88, rowY + 6, {
          width: 78,
          align: "right",
        });
    }

    if (d) {
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(TEXT_DARK)
        .text(d.label, MARGIN_LEFT + halfW + 10, rowY + 6, {
          width: halfW - 98,
        });
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor(TEXT_DARK)
        .text(formatINR(d.amount), MARGIN_RIGHT - 88, rowY + 6, {
          width: 78,
          align: "right",
        });
    }

    rowY += salRowH;
  }

  // Totals Row
  const totalRowH = 24;
  doc
    .rect(MARGIN_LEFT, rowY, halfW, totalRowH)
    .fillAndStroke("#f1f5f9", BORDER);
  doc
    .rect(MARGIN_LEFT + halfW, rowY, halfW, totalRowH)
    .fillAndStroke("#f1f5f9", BORDER);

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(TEXT_DARK);
  doc.text("Total Earnings", MARGIN_LEFT + 10, rowY + 7);
  doc.text(
    formatINR(data.totals.totalEarnings),
    MARGIN_LEFT + halfW - 88,
    rowY + 7,
    { width: 78, align: "right" }
  );

  doc.text("Total Deductions", MARGIN_LEFT + halfW + 10, rowY + 7);
  doc.text(
    formatINR(data.totals.totalDeductions),
    MARGIN_RIGHT - 88,
    rowY + 7,
    { width: 78, align: "right" }
  );

  rowY += totalRowH;

  // Outer Frame for Salary Table
  doc
    .rect(MARGIN_LEFT, salTableY, CONTENT_WIDTH, rowY - salTableY)
    .lineWidth(1)
    .strokeColor(BORDER)
    .stroke();

  // --- 4. SUMMARY SECTION ---
  const summaryY = rowY + 16;
  const summaryBoxW = CONTENT_WIDTH;

  // Summary Breakdown Box
  doc
    .rect(MARGIN_LEFT, summaryY, summaryBoxW, 74)
    .fillAndStroke("#ffffff", BORDER);

  // Row 1: Net Salary Payable (Excl. Incentives)
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(TEXT_MUTED)
    .text("Net Salary Payable (Excl. Incentives):", MARGIN_LEFT + 12, summaryY + 10);
  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(TEXT_DARK)
    .text(
      `INR ${formatINR(data.totals.netSalaryExclIncentives)}`,
      MARGIN_RIGHT - 152,
      summaryY + 10,
      { width: 140, align: "right" }
    );

  // Row 2: Total Incentives
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(TEXT_MUTED)
    .text("Total Incentives:", MARGIN_LEFT + 12, summaryY + 27);
  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(TEXT_DARK)
    .text(
      `INR ${formatINR(data.totals.totalIncentives)}`,
      MARGIN_RIGHT - 152,
      summaryY + 27,
      { width: 140, align: "right" }
    );

  // Highlighted Total Net Payable Strip
  const netStripY = summaryY + 44;
  doc
    .rect(MARGIN_LEFT, netStripY, summaryBoxW, 30)
    .fillAndStroke(PRIMARY, PRIMARY);

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor("#ffffff")
    .text("TOTAL NET PAYABLE", MARGIN_LEFT + 12, netStripY + 9);

  doc
    .font("Helvetica-Bold")
    .fontSize(13)
    .fillColor("#ffffff")
    .text(
      `INR ${formatINR(data.totals.totalNetPayable)}`,
      MARGIN_RIGHT - 172,
      netStripY + 8,
      { width: 160, align: "right" }
    );

  // Net Pay in Words Box
  const wordsBoxY = summaryY + 82;
  doc
    .rect(MARGIN_LEFT, wordsBoxY, CONTENT_WIDTH, 32)
    .fillAndStroke("#f8fafc", BORDER);

  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(TEXT_MUTED)
    .text("Net Pay in Words:", MARGIN_LEFT + 12, wordsBoxY + 10, {
      continued: true,
    })
    .font("Helvetica-Bold")
    .fillColor(TEXT_DARK)
    .text(`  ${data.totals.netPayInWords}`, {
      width: CONTENT_WIDTH - 24,
    });

  // --- 5. FOOTER & COMPANY STAMP / AUTHORIZED SIGNATORY ---
  const sealAreaY = Math.max(wordsBoxY + 46, doc.page.height - 158);
  const sealBoxW = 195;
  const sealBoxH = 86;
  const sealBoxX = MARGIN_RIGHT - sealBoxW;
  const stampPath = path.join(__dirname, "../assets/images/traincape-stamp.png");

  if (fs.existsSync(stampPath)) {
    doc.image(stampPath, sealBoxX + 15, sealAreaY, {
      fit: [165, 68],
      align: "center",
      valign: "center",
    });

    doc
      .moveTo(sealBoxX + 15, sealAreaY + 70)
      .lineTo(sealBoxX + sealBoxW - 15, sealAreaY + 70)
      .lineWidth(0.75)
      .strokeColor(BORDER)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .fillColor(TEXT_MUTED)
      .text("Authorized Signatory / Company Seal", sealBoxX, sealAreaY + 74, {
        width: sealBoxW,
        align: "center",
      });
  } else {
    // Fallback placeholder if stamp asset is missing
    doc
      .rect(sealBoxX, sealAreaY, sealBoxW, sealBoxH - 10)
      .lineWidth(0.75)
      .dash(3, { space: 3 })
      .strokeColor("#94a3b8")
      .stroke()
      .undash();

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor("#64748b")
      .text("Company Seal / Authorized Signatory", sealBoxX, sealAreaY + sealBoxH - 24, {
        width: sealBoxW,
        align: "center",
      });
  }

  // Computer-generated footer note
  doc
    .moveTo(MARGIN_LEFT, doc.page.height - 56)
    .lineTo(MARGIN_RIGHT, doc.page.height - 56)
    .lineWidth(0.5)
    .strokeColor(LIGHT_BORDER)
    .stroke();

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor("#64748b")
    .text(
      "This is a computer-generated document and does not require a physical signature.",
      MARGIN_LEFT,
      doc.page.height - 46,
      { align: "center", width: CONTENT_WIDTH }
    );
};

module.exports = {
  MONTHS,
  DEFAULT_COMPANY,
  formatINR,
  numberToIndianWords,
  buildPayslipData,
  renderPayslipPDF,
};
