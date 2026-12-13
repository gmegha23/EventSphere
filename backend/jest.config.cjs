module.exports = {
  preset: "ts-jest/presets/default-esm",
  testEnvironment: "node",
  testTimeout: 30000,
  testMatch: ["**/test/auth.test.ts", "**/test/events.test.ts", "**/test/bookings.test.ts", "**/test/organizerBookings.test.ts", "**/test/organizerProfile.test.ts", "**/test/customerProfile.test.ts", "**/test/customerManagement.test.ts", "**/test/adminBookings.test.ts", "**/test/adminDashboard.test.ts", "**/test/adminReports.test.ts", "**/test/adminProfile.test.ts", "**/test/cors.test.ts", "**/test/businessWorkflow.integration.test.ts", "**/test/tickets.test.ts"],
  extensionsToTreatAsEsm: [".ts"],
  transform: { "^.+\\.tsx?$": ["ts-jest", { useESM: true, tsconfig: "tsconfig.json" }] },
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
};
