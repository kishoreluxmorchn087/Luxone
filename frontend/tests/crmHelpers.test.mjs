import assert from "node:assert/strict";
import test from "node:test";
import { distributeChartPercentages, filterRecords, sortRecords } from "../src/lib/shared/crmHelpers.ts";
import { formatProductType } from "../src/lib/shared/productType.ts";
import { getInventorySortConfig } from "../src/inventory/config.ts";

test("Product type display labels preserve title casing without changing unknown values", () => {
  assert.equal(formatProductType("software"), "Software");
  assert.equal(formatProductType("service"), "Service");
  assert.equal(formatProductType("addon"), "Add-on");
  assert.equal(formatProductType("bundle"), "Bundle");
  assert.equal(formatProductType("Custom Type"), "Custom Type");
});

test("sortRecords sorts strings alphabetically and handles empty values", () => {
  const vendors = [
    { vendorName: "Zenith" },
    { vendorName: null },
    { vendorName: "acme" },
    { vendorName: "Beta" },
  ];

  assert.deepEqual(
    sortRecords(vendors, "vendorName", "asc").map((vendor) => vendor.vendorName),
    [null, "acme", "Beta", "Zenith"]
  );
  assert.deepEqual(
    sortRecords(vendors, "vendorName", "desc").map((vendor) => vendor.vendorName),
    ["Zenith", "Beta", "acme", null]
  );
});

test("sortRecords sorts numeric values numerically in either direction", () => {
  const values = [{ amount: 10 }, { amount: 2 }, { amount: null }];

  assert.deepEqual(
    sortRecords(values, "amount", "asc").map((row) => row.amount),
    [null, 2, 10]
  );
  assert.deepEqual(
    sortRecords(values, "amount", "desc").map((row) => row.amount),
    [10, 2, null]
  );
});

test("Inventory sort fields are limited to each module's configured columns", () => {
  const expectedFields = {
    vendors: ["Vendor Name", "Email", "Phone", "Website", "Vendor Owner"],
    products: ["Product Name", "SKU", "Type", "Billing Cycle", "Vendor", "Category", "Unit Price", "Deployment"],
    "price-books": ["Price Book Name", "Owner", "Status", "Pricing Model", "Updated At"],
    quotes: ["Subject", "Quote Stage", "Account", "Contact", "Valid Until", "Grand Total"],
    "sales-orders": ["Subject", "Status", "Account", "Contact", "Due Date", "Grand Total"],
    "purchase-orders": ["Subject", "Vendor", "PO Number", "Status", "Due Date", "Grand Total"],
    invoices: ["Subject", "Status", "Account", "Invoice Date", "Due Date", "Grand Total"],
    configurator: ["Name", "Target Module", "Layout", "Subform", "Lookup", "Status"],
  };

  for (const [moduleKey, fields] of Object.entries(expectedFields)) {
    const { sortFields, sortFieldKeyMap } = getInventorySortConfig(moduleKey);

    assert.deepEqual(sortFields, ["None", ...fields], `${moduleKey} sort fields`);
    assert.deepEqual(
      Object.keys(sortFieldKeyMap),
      fields,
      `${moduleKey} sort field mappings`
    );

    for (const field of fields) {
      const key = sortFieldKeyMap[field];
      assert.ok(key, `${moduleKey} ${field} has a record key`);

      const rows = [{ [key]: "Zulu" }, { [key]: "Alpha" }];
      assert.deepEqual(
        sortRecords(rows, key, "asc").map((row) => row[key]),
        ["Alpha", "Zulu"],
        `${moduleKey} ${field} sorts ascending`
      );
      assert.deepEqual(
        sortRecords(rows, key, "desc").map((row) => row[key]),
        ["Zulu", "Alpha"],
        `${moduleKey} ${field} sorts descending`
      );
    }
  }
});

test("Chart percentages distribute remainder so displayed totals equal 100%", () => {
  const threeWay = distributeChartPercentages([1, 1, 1], 3);
  assert.deepEqual(threeWay, [33.34, 33.33, 33.33]);
  assert.equal(
    Number(threeWay.reduce((total, percentage) => total + percentage, 0).toFixed(2)),
    100
  );

  const sixWay = distributeChartPercentages([1, 1, 1, 1, 1, 1], 6);
  assert.equal(
    Number(sixWay.reduce((total, percentage) => total + percentage, 0).toFixed(2)),
    100
  );
});

test("filterRecords searches configured searchKeys even when fields are not visible columns", () => {
  const columns = [{ key: "subject", label: "Subject" }];
  const cases = [
    { id: "1", caseNumber: "CAS0001", subject: "Login issue", relatedTo: "Arun Kumar" },
    { id: "2", caseNumber: "CAS0002", subject: "Billing question", relatedTo: "Priya Devi" },
  ];
  const caseKeys = ["caseNumber", "subject", "relatedTo"];

  assert.deepEqual(filterRecords(cases, columns, {}, "CAS0002", caseKeys).map((r) => r.id), ["2"]);
  assert.deepEqual(filterRecords(cases, columns, {}, "arun", caseKeys).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRecords(cases, columns, {}, "billing", caseKeys).map((r) => r.id), ["2"]);

  const solutions = [
    { id: "1", solutionTitle: "Reset Password", question: "Forgot login", answer: "Click reset link", resolutionSteps: "Verify OTP" },
    { id: "2", solutionTitle: "Export CSV", question: "Download data", answer: "Use export button", resolutionSteps: "Select columns" },
  ];
  const solutionKeys = ["solutionTitle", "question", "answer", "resolutionSteps"];

  assert.deepEqual(filterRecords(solutions, [{ key: "solutionTitle", label: "Title" }], {}, "verify otp", solutionKeys).map((r) => r.id), ["1"]);
  assert.deepEqual(filterRecords(solutions, [{ key: "solutionTitle", label: "Title" }], {}, "export button", solutionKeys).map((r) => r.id), ["2"]);

  const appointments = [
    { id: "11", appointmentNumber: "APT-000011", appointmentForDisplay: "Karthik", serviceName: "Onboarding" },
    { id: "12", appointmentNumber: "APT-000012", appointmentForDisplay: "Meera", serviceName: "Audit" },
  ];
  const appointmentKeys = ["appointmentNumber", "id", "appointmentForDisplay", "serviceName"];

  assert.deepEqual(filterRecords(appointments, [], {}, "APT-000012", appointmentKeys).map((r) => r.id), ["12"]);
  assert.deepEqual(filterRecords(appointments, [], {}, "karthik", appointmentKeys).map((r) => r.id), ["11"]);
  assert.deepEqual(filterRecords(appointments, [], {}, "audit", appointmentKeys).map((r) => r.id), ["12"]);
});
