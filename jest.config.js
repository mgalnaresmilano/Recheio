const { jestConfig } = require('@salesforce/sfdx-lwc-jest/config');

module.exports = {
    ...jestConfig,
    moduleNameMapper: {
        ...(jestConfig.moduleNameMapper || {}),
        // Módulo só de CSS partilhado pelos LWC da demo.
        '^c/recheioEstilos$': '<rootDir>/force-app/main/default/lwc/recheioEstilos/recheioEstilos.css',
        '^c/recheioInterativo$': '<rootDir>/force-app/main/default/lwc/recheioInterativo/recheioInterativo.css'
    },
    modulePathIgnorePatterns: ['<rootDir>/.localdevserver', '<rootDir>/scripts']
};
