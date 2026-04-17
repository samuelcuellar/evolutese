module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },
  moduleNameMapper: {
    // uuid v13 is ESM-only; redirect to a CJS shim for Jest
    '^uuid$': '<rootDir>/__mocks__/uuid.js',
    // Use source directly so runtime changes are caught immediately
    '^@evolutese/runtime$':        '<rootDir>/../packages/runtime/src/index.ts',
    '^@evolutese/runtime/(.*)$':   '<rootDir>/../packages/runtime/src/$1',
    '^@evolutese/sdk$':            '<rootDir>/../packages/sdk/dist/index.js',
    // Use dist for packages that tests don't need to pierce into
    '^@evolutese/agent-catalog$':  '<rootDir>/../packages/agent-catalog/dist/index.js',
    '^@evolutese/shared$':         '<rootDir>/../packages/runtime/src/shared/index.ts',
  },
  transformIgnorePatterns: ['node_modules/(?!@evolutese)'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  testTimeout: 30000,
};
