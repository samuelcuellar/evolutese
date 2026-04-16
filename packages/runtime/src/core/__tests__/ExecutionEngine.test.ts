
import { ExecutionEngine } from '../ExecutionEngine';
import { IStateManager } from '../StateManager';
import { AuditLogger } from '../AuditLogger';
import { AgentResolver } from '../../utils/AgentResolver';
import { AgentDefinition } from '../../shared/index';

describe('ExecutionEngine', () => {
    let engine: ExecutionEngine;
    let mockStateManager: jest.Mocked<IStateManager>;
    let mockAuditLogger: jest.Mocked<AuditLogger>;
    let mockResolver: jest.Mocked<AgentResolver>;
    let mockConnectorExecutor: { execute: jest.Mock, executeAgent?: jest.Mock };

    beforeEach(() => {
        mockStateManager = {
            createExecutionContext: jest.fn().mockResolvedValue('exec-123'),
            updateState: jest.fn().mockResolvedValue(undefined),
            getState: jest.fn(),
            listExecutions: jest.fn()
        } as unknown as jest.Mocked<IStateManager>;

        mockAuditLogger = {
            logExecution: jest.fn(),
            logError: jest.fn(),
            logLifecycle: jest.fn(),
            logNegotiation: jest.fn()
        } as unknown as jest.Mocked<AuditLogger>;

        mockResolver = {
            getAgent: jest.fn(),
            match: jest.fn(),
            getAgentConfig: jest.fn()
        };

        mockConnectorExecutor = {
            execute: jest.fn(),
            executeAgent: jest.fn()
        };

        engine = new ExecutionEngine(
            mockStateManager,
            mockAuditLogger,
            mockResolver,
            mockConnectorExecutor
        );
    });

    it('should execute a simple action via connector', async () => {
        const agentDef: AgentDefinition = {
            id: 'test-agent',
            version: '1.0.0',
            name: 'test',
            actions: [
                { id: 'act1', connector: 'test-conn', params: { val: 'test' } }
            ]
        };

        mockResolver.getAgent.mockReturnValue({ definition: agentDef });
        mockConnectorExecutor.execute.mockResolvedValue('success');

        const result = await engine.executeAction('exec-1', {
            type: 'test.act1',
            params: {}
        });

        expect(result).toBe('success');
        expect(mockConnectorExecutor.execute).toHaveBeenCalledWith(
            'test-conn',
            { val: 'test' },
            expect.objectContaining({ action: 'act1' })
        );
    });

    it('should execute flow with conditional step', async () => {
        const agentDef: AgentDefinition = {
            id: 'test-agent',
            version: '1.0.0',
            name: 'test',
            actions: [
                { id: 'act1', connector: 'conn', params: {} }
            ],
            flows: {
                flow1: {
                    steps: [
                        { id: 'step1', action: 'act1' },
                        { id: 'step2', action: 'noop', condition: 'step1.acknowledged == true' },
                        { id: 'finish', action: 'noop' }
                    ]
                }
            }
        };

        mockResolver.getAgent.mockReturnValue({ definition: agentDef });
        mockConnectorExecutor.execute.mockResolvedValue({ acknowledged: true });

        const result = await engine.executeAction('exec-1', {
            type: 'test.flow1',
            params: {}
        });

        expect(result).toBeDefined();
    });

    it('should execute cross-agent call', async () => {
        const agentDef: AgentDefinition = {
            id: 'parent',
            version: '1.0.0',
            name: 'parent',
            actions: [
                { id: 'callChild', agent: 'child', action: 'doSomething' }
            ]
        };

        mockResolver.getAgent.mockReturnValue({ definition: agentDef });
        (mockConnectorExecutor.executeAgent as jest.Mock).mockResolvedValue('child-result');

        const result = await engine.executeAction('exec-1', {
            type: 'parent.callChild',
            params: {}
        });

        expect(result).toBe('child-result');
        expect(mockConnectorExecutor.executeAgent).toHaveBeenCalledWith(
            'child', 'doSomething', expect.any(Object)
        );
    });
});
