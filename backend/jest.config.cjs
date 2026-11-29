module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  extensionsToTreatAsEsm: ['.ts'],
  testMatch: ['**/*.spec.ts'],

  setupFiles: ['reflect-metadata'],

  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        swcrc: false,
        jsc: {
          parser: {
            syntax: 'typescript',
            decorators: true,
          },
          transform: {
            legacyDecorator: true,
            decoratorMetadata: true,
          },
          target: 'es2022',
        },
        module: {
          type: 'es6',
        },
      },
    ],
  },

  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },

  clearMocks: true,

  collectCoverageFrom: [
    'src/auth/**/*.ts',
    '!src/auth/**/*.spec.ts',
    '!src/auth/**/*.module.ts',
    '!src/auth/dto/**',
    '!src/auth/decorators/**',
  ],

  coverageDirectory: 'coverage/auth',
};