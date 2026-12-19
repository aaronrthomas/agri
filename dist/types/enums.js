"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SeasonType = exports.SubsidyStatus = exports.NotificationType = exports.NotificationStatus = exports.NotificationChannel = exports.OperatorPaymentStatus = exports.MaintenanceStatus = exports.MaintenanceType = exports.LedgerEntryType = exports.PaymentStatus = exports.PaymentMethod = exports.InvoiceStatus = exports.InvoiceSourceType = exports.ToolRentalStatus = exports.ConfirmationStatus = exports.JobStatus = exports.AllocationStatus = exports.BookingStatus = exports.WageType = exports.EmploymentStatus = exports.BillingUnit = exports.EquipmentCondition = exports.EquipmentStatus = exports.AreaUnit = exports.CropType = exports.FarmerStatus = exports.Language = exports.RoleName = void 0;
var RoleName;
(function (RoleName) {
    RoleName["ADMIN"] = "ADMIN";
    RoleName["MANAGER"] = "MANAGER";
    RoleName["OPERATOR"] = "OPERATOR";
    RoleName["ACCOUNTANT"] = "ACCOUNTANT";
})(RoleName || (exports.RoleName = RoleName = {}));
var Language;
(function (Language) {
    Language["HI"] = "HI";
    Language["EN"] = "EN";
    Language["MR"] = "MR";
    Language["GU"] = "GU";
})(Language || (exports.Language = Language = {}));
var FarmerStatus;
(function (FarmerStatus) {
    FarmerStatus["ACTIVE"] = "ACTIVE";
    FarmerStatus["INACTIVE"] = "INACTIVE";
    FarmerStatus["BLOCKED"] = "BLOCKED";
})(FarmerStatus || (exports.FarmerStatus = FarmerStatus = {}));
var CropType;
(function (CropType) {
    CropType["SOYBEAN"] = "SOYBEAN";
    CropType["WHEAT"] = "WHEAT";
    CropType["OTHERS"] = "OTHERS";
})(CropType || (exports.CropType = CropType = {}));
var AreaUnit;
(function (AreaUnit) {
    AreaUnit["ACRE"] = "ACRE";
    AreaUnit["BIGHA"] = "BIGHA";
})(AreaUnit || (exports.AreaUnit = AreaUnit = {}));
var EquipmentStatus;
(function (EquipmentStatus) {
    EquipmentStatus["AVAILABLE"] = "AVAILABLE";
    EquipmentStatus["RESERVED"] = "RESERVED";
    EquipmentStatus["IN_USE"] = "IN_USE";
    EquipmentStatus["UNDER_MAINTENANCE"] = "UNDER_MAINTENANCE";
    EquipmentStatus["OUT_OF_SERVICE"] = "OUT_OF_SERVICE";
})(EquipmentStatus || (exports.EquipmentStatus = EquipmentStatus = {}));
var EquipmentCondition;
(function (EquipmentCondition) {
    EquipmentCondition["EXCELLENT"] = "EXCELLENT";
    EquipmentCondition["GOOD"] = "GOOD";
    EquipmentCondition["FAIR"] = "FAIR";
    EquipmentCondition["POOR"] = "POOR";
    EquipmentCondition["DAMAGED"] = "DAMAGED";
})(EquipmentCondition || (exports.EquipmentCondition = EquipmentCondition = {}));
var BillingUnit;
(function (BillingUnit) {
    BillingUnit["HOUR"] = "HOUR";
    BillingUnit["ACRE"] = "ACRE";
    BillingUnit["DAY"] = "DAY";
})(BillingUnit || (exports.BillingUnit = BillingUnit = {}));
var EmploymentStatus;
(function (EmploymentStatus) {
    EmploymentStatus["ACTIVE"] = "ACTIVE";
    EmploymentStatus["ON_LEAVE"] = "ON_LEAVE";
    EmploymentStatus["INACTIVE"] = "INACTIVE";
    EmploymentStatus["TERMINATED"] = "TERMINATED";
})(EmploymentStatus || (exports.EmploymentStatus = EmploymentStatus = {}));
var WageType;
(function (WageType) {
    WageType["MONTHLY_SALARY"] = "MONTHLY_SALARY";
    WageType["HOURLY"] = "HOURLY";
    WageType["DAILY"] = "DAILY";
})(WageType || (exports.WageType = WageType = {}));
var BookingStatus;
(function (BookingStatus) {
    BookingStatus["PENDING"] = "PENDING";
    BookingStatus["CONFIRMED"] = "CONFIRMED";
    BookingStatus["SCHEDULED"] = "SCHEDULED";
    BookingStatus["IN_PROGRESS"] = "IN_PROGRESS";
    BookingStatus["COMPLETED"] = "COMPLETED";
    BookingStatus["CANCELLED"] = "CANCELLED";
})(BookingStatus || (exports.BookingStatus = BookingStatus = {}));
var AllocationStatus;
(function (AllocationStatus) {
    AllocationStatus["ACTIVE"] = "ACTIVE";
    AllocationStatus["COMPLETED"] = "COMPLETED";
    AllocationStatus["CANCELLED"] = "CANCELLED";
})(AllocationStatus || (exports.AllocationStatus = AllocationStatus = {}));
var JobStatus;
(function (JobStatus) {
    JobStatus["ASSIGNED"] = "ASSIGNED";
    JobStatus["IN_PROGRESS"] = "IN_PROGRESS";
    JobStatus["SUBMITTED"] = "SUBMITTED";
    JobStatus["CONFIRMED"] = "CONFIRMED";
    JobStatus["DISPUTED"] = "DISPUTED";
    JobStatus["COMPLETED"] = "COMPLETED";
    JobStatus["CANCELLED"] = "CANCELLED";
})(JobStatus || (exports.JobStatus = JobStatus = {}));
var ConfirmationStatus;
(function (ConfirmationStatus) {
    ConfirmationStatus["APPROVED"] = "APPROVED";
    ConfirmationStatus["DISPUTED"] = "DISPUTED";
})(ConfirmationStatus || (exports.ConfirmationStatus = ConfirmationStatus = {}));
var ToolRentalStatus;
(function (ToolRentalStatus) {
    ToolRentalStatus["CHECKED_OUT"] = "CHECKED_OUT";
    ToolRentalStatus["RETURNED"] = "RETURNED";
    ToolRentalStatus["OVERDUE"] = "OVERDUE";
    ToolRentalStatus["CANCELLED"] = "CANCELLED";
})(ToolRentalStatus || (exports.ToolRentalStatus = ToolRentalStatus = {}));
var InvoiceSourceType;
(function (InvoiceSourceType) {
    InvoiceSourceType["JOB"] = "JOB";
    InvoiceSourceType["TOOL_RENTAL"] = "TOOL_RENTAL";
    InvoiceSourceType["MANUAL"] = "MANUAL";
})(InvoiceSourceType || (exports.InvoiceSourceType = InvoiceSourceType = {}));
var InvoiceStatus;
(function (InvoiceStatus) {
    InvoiceStatus["DRAFT"] = "DRAFT";
    InvoiceStatus["ISSUED"] = "ISSUED";
    InvoiceStatus["PARTIALLY_PAID"] = "PARTIALLY_PAID";
    InvoiceStatus["PAID"] = "PAID";
    InvoiceStatus["OVERDUE"] = "OVERDUE";
    InvoiceStatus["CANCELLED"] = "CANCELLED";
})(InvoiceStatus || (exports.InvoiceStatus = InvoiceStatus = {}));
var PaymentMethod;
(function (PaymentMethod) {
    PaymentMethod["CASH"] = "CASH";
    PaymentMethod["UPI"] = "UPI";
    PaymentMethod["BANK_TRANSFER"] = "BANK_TRANSFER";
    PaymentMethod["DEFERRED"] = "DEFERRED";
    PaymentMethod["ADJUSTMENT"] = "ADJUSTMENT";
})(PaymentMethod || (exports.PaymentMethod = PaymentMethod = {}));
var PaymentStatus;
(function (PaymentStatus) {
    PaymentStatus["COMPLETED"] = "COMPLETED";
    PaymentStatus["REVERSED"] = "REVERSED";
    PaymentStatus["PENDING"] = "PENDING";
})(PaymentStatus || (exports.PaymentStatus = PaymentStatus = {}));
var LedgerEntryType;
(function (LedgerEntryType) {
    LedgerEntryType["INVOICE_DEBIT"] = "INVOICE_DEBIT";
    LedgerEntryType["PAYMENT_CREDIT"] = "PAYMENT_CREDIT";
    LedgerEntryType["REVERSAL_DEBIT"] = "REVERSAL_DEBIT";
    LedgerEntryType["ADJUSTMENT_CREDIT"] = "ADJUSTMENT_CREDIT";
    LedgerEntryType["ADJUSTMENT_DEBIT"] = "ADJUSTMENT_DEBIT";
    LedgerEntryType["DEPOSIT_COLLECTED"] = "DEPOSIT_COLLECTED";
    LedgerEntryType["DEPOSIT_REFUNDED"] = "DEPOSIT_REFUNDED";
    LedgerEntryType["DEPOSIT_FORFEITED"] = "DEPOSIT_FORFEITED";
})(LedgerEntryType || (exports.LedgerEntryType = LedgerEntryType = {}));
var MaintenanceType;
(function (MaintenanceType) {
    MaintenanceType["PREVENTIVE"] = "PREVENTIVE";
    MaintenanceType["BREAKDOWN"] = "BREAKDOWN";
    MaintenanceType["REPAIR"] = "REPAIR";
    MaintenanceType["INSPECTION"] = "INSPECTION";
})(MaintenanceType || (exports.MaintenanceType = MaintenanceType = {}));
var MaintenanceStatus;
(function (MaintenanceStatus) {
    MaintenanceStatus["REPORTED"] = "REPORTED";
    MaintenanceStatus["ASSIGNED"] = "ASSIGNED";
    MaintenanceStatus["IN_PROGRESS"] = "IN_PROGRESS";
    MaintenanceStatus["COMPLETED"] = "COMPLETED";
    MaintenanceStatus["CANCELLED"] = "CANCELLED";
})(MaintenanceStatus || (exports.MaintenanceStatus = MaintenanceStatus = {}));
var OperatorPaymentStatus;
(function (OperatorPaymentStatus) {
    OperatorPaymentStatus["PENDING"] = "PENDING";
    OperatorPaymentStatus["PAID"] = "PAID";
    OperatorPaymentStatus["CANCELLED"] = "CANCELLED";
})(OperatorPaymentStatus || (exports.OperatorPaymentStatus = OperatorPaymentStatus = {}));
var NotificationChannel;
(function (NotificationChannel) {
    NotificationChannel["IN_APP"] = "IN_APP";
    NotificationChannel["SMS"] = "SMS";
    NotificationChannel["WHATSAPP"] = "WHATSAPP";
})(NotificationChannel || (exports.NotificationChannel = NotificationChannel = {}));
var NotificationStatus;
(function (NotificationStatus) {
    NotificationStatus["PENDING"] = "PENDING";
    NotificationStatus["SENT"] = "SENT";
    NotificationStatus["FAILED"] = "FAILED";
    NotificationStatus["READ"] = "READ";
})(NotificationStatus || (exports.NotificationStatus = NotificationStatus = {}));
var NotificationType;
(function (NotificationType) {
    NotificationType["BOOKING_CONFIRMED"] = "BOOKING_CONFIRMED";
    NotificationType["BOOKING_RESCHEDULED"] = "BOOKING_RESCHEDULED";
    NotificationType["UPCOMING_JOB"] = "UPCOMING_JOB";
    NotificationType["JOB_COMPLETED"] = "JOB_COMPLETED";
    NotificationType["PAYMENT_DUE"] = "PAYMENT_DUE";
    NotificationType["PAYMENT_OVERDUE"] = "PAYMENT_OVERDUE";
    NotificationType["TOOL_RETURN_DUE"] = "TOOL_RETURN_DUE";
    NotificationType["TOOL_OVERDUE"] = "TOOL_OVERDUE";
    NotificationType["MAINTENANCE_DUE"] = "MAINTENANCE_DUE";
    NotificationType["MACHINE_BREAKDOWN"] = "MACHINE_BREAKDOWN";
    NotificationType["SPARE_PART_LOW_STOCK"] = "SPARE_PART_LOW_STOCK";
    NotificationType["GENERAL"] = "GENERAL";
})(NotificationType || (exports.NotificationType = NotificationType = {}));
var SubsidyStatus;
(function (SubsidyStatus) {
    SubsidyStatus["DRAFT"] = "DRAFT";
    SubsidyStatus["APPLIED"] = "APPLIED";
    SubsidyStatus["UNDER_VERIFICATION"] = "UNDER_VERIFICATION";
    SubsidyStatus["APPROVED"] = "APPROVED";
    SubsidyStatus["PARTIALLY_RECEIVED"] = "PARTIALLY_RECEIVED";
    SubsidyStatus["RECEIVED"] = "RECEIVED";
    SubsidyStatus["REJECTED"] = "REJECTED";
})(SubsidyStatus || (exports.SubsidyStatus = SubsidyStatus = {}));
var SeasonType;
(function (SeasonType) {
    SeasonType["KHARIF"] = "KHARIF";
    SeasonType["RABI"] = "RABI";
    SeasonType["ZAID"] = "ZAID";
})(SeasonType || (exports.SeasonType = SeasonType = {}));
//# sourceMappingURL=enums.js.map