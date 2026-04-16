import { logger, Connector } from '@evolutese/runtime';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Loads and executes seed data for all agents
 * Each agent can have a seed.json file with initial data
 */
export class AgentSeeder {
    /**
     * Seeds data for all agents that have seed files
     * Supports: seed.json (MongoDB), seed.sql (SQL DBs), seed.yml (generic)
     */
    static async seedAll(
        agentsDir: string,
        connectors: Record<string, Connector>
    ): Promise<void> {
        if (!fs.existsSync(agentsDir)) {
            logger.warn('[AgentSeeder] Agents directory not found, skipping seed');
            return;
        }

        const agentDirs = fs.readdirSync(agentsDir, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);

        for (const agentName of agentDirs) {
            const agentPath = path.join(agentsDir, agentName);

            // Check for seed files in order of preference
            const seedFiles: Array<{ path: string; type: 'json' | 'sql' | 'yml' }> = [
                { path: path.join(agentPath, 'seed.json'), type: 'json' },
                { path: path.join(agentPath, 'seed.sql'), type: 'sql' },
                { path: path.join(agentPath, 'seed.yml'), type: 'yml' }
            ];

            for (const seedFile of seedFiles) {
                if (fs.existsSync(seedFile.path)) {
                    await this.seedAgent(agentName, seedFile.path, seedFile.type, connectors);
                    break; // Only use first found seed file
                }
            }
        }
    }

    /**
     * Seeds data for a single agent from its seed file
     */
    private static async seedAgent(
        agentName: string,
        seedFile: string,
        fileType: 'json' | 'sql' | 'yml',
        connectors: Record<string, Connector>
    ): Promise<void> {
        try {
            const content = fs.readFileSync(seedFile, 'utf-8');

            // Handle SQL files differently
            if (fileType === 'sql') {
                await this.executeSqlSeed(agentName, content, connectors);
                return;
            }

            // Parse JSON or YAML
            let seedData: any;
            if (fileType === 'json') {
                seedData = JSON.parse(content);
            } else {
                // For YAML, use yamlLoader if needed in the future
                const { loadYamlFile } = await import('../utils/yamlLoader');
                const yamlLoader = loadYamlFile;
                seedData = yamlLoader(seedFile);
            }

            if (!seedData || !seedData.data) {
                logger.warn(`[AgentSeeder] No data found in seed file for agent '${agentName}'`);
                return;
            }

            logger.info(`[AgentSeeder] Seeding data for agent '${agentName}' from ${fileType} file`);

            // Execute each seed operation
            for (const operation of seedData.data) {
                const connector = connectors[operation.connector];
                if (!connector) {
                    logger.warn(`[AgentSeeder] Connector '${operation.connector}' not found for agent '${agentName}'`);
                    continue;
                }

                // Check if data already exists (if check is specified)
                if (operation.check) {
                    const existing = await connector.execute(operation.check);
                    if (existing && existing.length > 0) {
                        logger.debug(`[AgentSeeder] Data already exists for agent '${agentName}', skipping`);
                        continue;
                    }
                }

                // Execute the seed operation
                await connector.execute(operation.params);
                logger.debug(`[AgentSeeder] Seeded operation for agent '${agentName}'`);
            }

            logger.info(`[AgentSeeder] Successfully seeded data for agent '${agentName}'`);
        } catch (error) {
            logger.error(`[AgentSeeder] Failed to seed data for agent '${agentName}'`, {
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    /**
     * Executes SQL seed file
     */
    private static async executeSqlSeed(
        agentName: string,
        sqlContent: string,
        connectors: Record<string, Connector>
    ): Promise<void> {
        const sqlConnector = connectors.sql || connectors.postgres || connectors.mysql;

        if (!sqlConnector) {
            logger.warn(`[AgentSeeder] No SQL connector found for agent '${agentName}', skipping SQL seed`);
            return;
        }

        logger.info(`[AgentSeeder] Executing SQL seed for agent '${agentName}'`);

        try {
            // Execute SQL directly
            await sqlConnector.execute({ query: sqlContent });
            logger.info(`[AgentSeeder] Successfully executed SQL seed for agent '${agentName}'`);
        } catch (error) {
            logger.error(`[AgentSeeder] Failed to execute SQL seed for agent '${agentName}'`, {
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }
}
