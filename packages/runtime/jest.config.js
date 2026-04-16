module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    transform: {
        '^.+\\.tsx?$': ['ts-jest', {
            tsconfig: 'tsconfig.json'
        }],
    },
    moduleNameMapper: {
        '^@evolutese/shared$': '<rootDir>/../shared/dist/index.js',
        '^@evolutese/agent-catalog$': '<rootDir>/../agent-catalog/dist/index.js',
        '^@evolutese/runtime$': '<rootDir>/src/index.ts'
    },
    transformIgnorePatterns: [
        "node_modules/(?!@evolutese)"
    ],
    testMatch: ['**/__tests__/**/*.test.ts'],
};
