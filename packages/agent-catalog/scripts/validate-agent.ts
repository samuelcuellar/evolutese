
import path from 'path';
import { yamlLoader } from '@evolutese/shared';
import { AgentValidator } from '../src/registry/AgentValidator';

async function main() {
    const targetFile = process.argv[2];
    if (!targetFile) {
        console.error('Usage: ts-node validate-agent.ts <path-to-agent.yml>');
        process.exit(1);
    }

    const absolutePath = path.resolve(targetFile);
    console.log(`Validating agent definition: ${absolutePath}`);

    try {
        const definition = await yamlLoader(absolutePath);
        const validator = new AgentValidator();
        validator.validate(definition, absolutePath);
        console.log(`\n\u2705 Agent '${definition.name}' (v${definition.version ?? '?'}) is VALID.`);
    } catch (error) {
        console.error(`\n\u274C Validation Failed:`);
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    }
}

main().catch(err => {
    console.error('Unhandled Error:', err);
    process.exit(1);
});
