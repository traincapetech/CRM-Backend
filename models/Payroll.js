const mongoose = require("mongoose");

const payrollSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: false,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: false,
    },
    isCustomPayee: {
      type: Boolean,
      default: false,
    },
    customPayeeName: {
      type: String,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
    },
    baseSalary: {
      type: Number,
      required: true,
    },
    daysPresent: {
      type: Number,
      required: true,
      default: 0,
    },
    calculatedSalary: {
      type: Number,
      required: true,
      default: 0,
    },
    workingDays: {
      type: Number,
      required: true,
      default: 30,
    },
    presentDays: {
      type: Number,
      required: true,
      default: 0,
    },
    absentDays: {
      type: Number,
      required: true,
      default: 0,
    },
    halfDays: {
      type: Number,
      default: 0,
    },
    overtimeHours: {
      type: Number,
      default: 0,
    },

    // Salary Components
    basicAmount: {
      type: Number,
      default: 0,
    },
    hra: {
      type: Number,
      default: 0,
    },
    da: {
      type: Number,
      default: 0,
    },
    conveyanceAllowance: {
      type: Number,
      default: 0,
    },
    medicalAllowance: {
      type: Number,
      default: 0,
    },
    specialAllowance: {
      type: Number,
      default: 0,
    },
    overtimeAmount: {
      type: Number,
      default: 0,
    },
    reimbursements: {
      type: Number,
      default: 0,
    },

    // Incentives
    performanceBonus: {
      type: Number,
      default: 0,
    },
    projectBonus: {
      type: Number,
      default: 0,
    },
    attendanceBonus: {
      type: Number,
      default: 0,
    },
    festivalBonus: {
      type: Number,
      default: 0,
    },

    // Deductions
    pf: {
      type: Number,
      default: 0,
    },
    esi: {
      type: Number,
      default: 0,
    },
    tax: {
      type: Number,
      default: 0,
    },
    tds: {
      type: Number,
      default: 0,
    },
    loan: {
      type: Number,
      default: 0,
    },
    advanceDeduction: {
      type: Number,
      default: 0,
    },
    other: {
      type: Number,
      default: 0,
    },

    // Calculated Fields
    grossSalary: {
      type: Number,
      default: 0,
    },
    totalDeductions: {
      type: Number,
      default: 0,
    },
    netSalaryExceptIncentives: {
      type: Number,
      default: 0,
    },
    netSalary: {
      type: Number,
      default: 0,
    },

    // Status
    status: {
      type: String,
      enum: ["DRAFT", "APPROVED", "PAID", "CANCELLED"],
      default: "DRAFT",
    },

    // Approval
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    approvedDate: {
      type: Date,
    },

    // Due Date: Salary for month M is due on 10th of month M+1
    // (e.g. September salary is due on 10 October)
    dueDate: {
      type: Date,
      index: true,
    },

    // Payment
    paymentDate: {
      type: Date,
    },
    paymentMethod: {
      type: String,
      enum: ["BANK_TRANSFER", "CASH", "CHEQUE", "PAYTM_BANK", "PAYTM_UPI"],
      default: "BANK_TRANSFER",
    },

    // Paytm Payout Integration (migrated from Razorpay)
    // Migration Note: razorpayPayoutId, razorpayPayoutStatus, razorpayPayoutUTR, razorpayPayoutFees replaced
    paytmTransactionId: {
      type: String,
      default: null,
    },
    paytmPayoutStatus: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED", "PROCESSING", null],
      default: null,
    },

    // Split payout tracking: salary (Net Excl. Incentives) is paid monthly,
    // incentives (performance + project bonus) are paid quarterly.
    // Written only by the payout-run service (Paytm success or "paid offline").
    salaryPaid: {
      amount: { type: Number, default: 0 },
      paidAt: { type: Date },
      method: { type: String, enum: ["PAYTM", "OFFLINE", null], default: null },
    },
    incentivePaid: {
      amount: { type: Number, default: 0 },
      paidAt: { type: Date },
      method: { type: String, enum: ["PAYTM", "OFFLINE", null], default: null },
    },

    // Salary Slip
    salarySlipPath: {
      type: String,
    },

    notes: {
      type: String,
      maxlength: 1000,
    },
    auditLogs: [
      {
        message: String,
        changedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// Create compound index for employee, month, and year
payrollSchema.index(
  { employeeId: 1, month: 1, year: 1 },
  { 
    unique: true,
    partialFilterExpression: { employeeId: { $exists: true } }
  }
);

// Virtual for month name
payrollSchema.virtual("monthName").get(function () {
  const months = [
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
  return months[this.month - 1];
});

// Virtual for due status
payrollSchema.virtual("dueStatus").get(function () {
  if (this.status === "PAID") return "PAID";
  if (!this.dueDate) return "UNKNOWN";

  const now = new Date();
  const due = new Date(this.dueDate);
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());

  const diffTime = dueMidnight - nowMidnight;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "DUE_TODAY";
  if (diffDays > 0) return "UPCOMING";
  return "OVERDUE";
});

payrollSchema.virtual("dueDaysText").get(function () {
  if (this.status === "PAID") return "Paid";
  if (!this.dueDate) return "";

  const now = new Date();
  const due = new Date(this.dueDate);
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());

  const diffTime = dueMidnight - nowMidnight;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Due Today (10th)";
  if (diffDays > 0) return `Due in ${diffDays} day${diffDays === 1 ? "" : "s"}`;
  const overDays = Math.abs(diffDays);
  return `Overdue by ${overDays} day${overDays === 1 ? "" : "s"}`;
});

// Method to calculate salary based on manual input
payrollSchema.methods.calculateSalary = function () {
  console.log(
    "🧮 Starting fully manual salary calculation for payroll:",
    this._id,
  );
  console.log("📊 All input values:", {
    baseSalary: this.baseSalary,
    daysPresent: this.daysPresent,
    calculatedSalary: this.calculatedSalary,
    // Manual Allowances
    hra: this.hra,
    da: this.da,
    conveyanceAllowance: this.conveyanceAllowance,
    medicalAllowance: this.medicalAllowance,
    specialAllowance: this.specialAllowance,
    overtimeAmount: this.overtimeAmount,
    reimbursements: this.reimbursements,
    // Manual Bonuses
    performanceBonus: this.performanceBonus,
    projectBonus: this.projectBonus,
    attendanceBonus: this.attendanceBonus,
    festivalBonus: this.festivalBonus,
    // Manual Deductions
    pf: this.pf,
    esi: this.esi,
    tax: this.tax,
    loan: this.loan,
    other: this.other,
  });

  // 1. Basic amount is the manually calculated salary
  this.basicAmount = this.calculatedSalary || 0;
  console.log("💰 Basic amount (calculated salary):", this.basicAmount);

  // 2. Calculate gross salary = basic + ALL manual allowances + ALL manual bonuses
  this.grossSalary =
    this.basicAmount +
    (this.hra || 0) +
    (this.da || 0) +
    (this.conveyanceAllowance || 0) +
    (this.medicalAllowance || 0) +
    (this.specialAllowance || 0) +
    (this.overtimeAmount || 0) +
    (this.reimbursements || 0) +
    (this.performanceBonus || 0) +
    (this.projectBonus || 0) +
    (this.attendanceBonus || 0) +
    (this.festivalBonus || 0);

  console.log("💵 Gross salary calculated:", {
    basicAmount: this.basicAmount,
    totalAllowances:
      (this.hra || 0) +
      (this.da || 0) +
      (this.conveyanceAllowance || 0) +
      (this.medicalAllowance || 0) +
      (this.specialAllowance || 0) +
      (this.overtimeAmount || 0) +
      (this.reimbursements || 0),
    totalBonuses:
      (this.performanceBonus || 0) +
      (this.projectBonus || 0) +
      (this.attendanceBonus || 0) +
      (this.festivalBonus || 0),
    grossSalary: this.grossSalary,
  });

  // 3. Calculate total deductions = ALL manual deductions
  this.totalDeductions =
    (this.pf || 0) +
    (this.esi || 0) +
    (this.tax || 0) +
    (this.tds || 0) +
    (this.loan || 0) +
    (this.advanceDeduction || 0) +
    (this.other || 0);

  console.log("📉 Deductions calculated:", {
    pf: this.pf || 0,
    esi: this.esi || 0,
    tax: this.tax || 0,
    loan: this.loan || 0,
    advanceDeduction: this.advanceDeduction || 0,
    other: this.other || 0,
    totalDeductions: this.totalDeductions,
  });

  // 4. Calculate net salary except incentives (performanceBonus and projectBonus)
  const incentives = (this.performanceBonus || 0) + (this.projectBonus || 0);
  this.netSalaryExceptIncentives = this.grossSalary - this.totalDeductions - incentives;

  // 5. Calculate net salary = gross - total deductions
  this.netSalary = this.grossSalary - this.totalDeductions;

  console.log("🎯 Final manual calculation:", {
    grossSalary: this.grossSalary,
    totalDeductions: this.totalDeductions,
    netSalaryExceptIncentives: this.netSalaryExceptIncentives,
    netSalary: this.netSalary,
  });

  console.log(
    "✅ Formula: Basic + All Allowances + All Bonuses - All Deductions = Net Salary",
  );
  console.log(
    `✅ ${this.basicAmount} + ${(this.hra || 0) + (this.da || 0) + (this.conveyanceAllowance || 0) + (this.medicalAllowance || 0) + (this.specialAllowance || 0) + (this.overtimeAmount || 0) + (this.reimbursements || 0)} + ${(this.performanceBonus || 0) + (this.projectBonus || 0) + (this.attendanceBonus || 0) + (this.festivalBonus || 0)} - ${this.totalDeductions} = ${this.netSalary}`,
  );

  return this.netSalary;
};

// Pre-save middleware to calculate salary and due date
payrollSchema.pre("save", function (next) {
  // Always recalculate when saving
  this.calculateSalary();

  // Automatic 10th-of-next-month due date calculation
  // E.g. September (month: 9) -> Due on 10 October
  if (this.month && this.year) {
    const nextMonth = this.month === 12 ? 1 : this.month + 1;
    const nextYear = this.month === 12 ? this.year + 1 : this.year;
    this.dueDate = new Date(Date.UTC(nextYear, nextMonth - 1, 10, 0, 0, 0));
  }

  next();
});

module.exports = mongoose.model("Payroll", payrollSchema);
