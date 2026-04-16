
import { parameterResolver, ConnectorExecutionContext } from '../../shared/index';

describe('ParameterResolver (Integration from Shared)', () => {

    describe('resolve', () => {
        it('should resolve $input to context.input', () => {
            const context: ConnectorExecutionContext = {
                input: { foo: 'bar' },
                agent: 'test-agent',
                action: 'test-action',
                intent: 'test.intent'
            };

            const result = parameterResolver.resolve('$input', context);
            expect(result).toEqual({ foo: 'bar' });
        });

        it('should throw error if $input is requested but context.input is missing', () => {
            const context: ConnectorExecutionContext = {
                agent: 'test-agent',
                action: 'test-action',
                intent: 'test.intent'
            };

            expect(() => parameterResolver.resolve('$input', context)).toThrow("Context input required for '$input' resolution");
        });
    });

    describe('resolveString', () => {
        it('should preserve object type for exact variable match', () => {
            const context: ConnectorExecutionContext = {
                input: { nested: 'obj' },
                agent: 'test', action: 'test', intent: 'test'
            };
            const result = parameterResolver.resolveString('${input}', context);
            expect(result).toEqual({ nested: 'obj' });

            const result2 = parameterResolver.resolveString('{{input}}', context);
            expect(result2).toEqual({ nested: 'obj' });
        });

        it('should stringify object for embedded variable', () => {
            const context: ConnectorExecutionContext = {
                input: { val: 1 },
                agent: 'test', action: 'test', intent: 'test'
            };
            const result = parameterResolver.resolveString('Value is ${input}', context);
            expect(result).toBe('Value is {"val":1}');
        });
    });

    describe('resolveObject', () => {
        it('should deeply resolve parameters in an object', () => {
            const context: ConnectorExecutionContext = {
                input: { userId: 123 },
                agent: 'test',
                action: 'test',
                intent: 'test'
            };

            const params = {
                data: '$input',
                static: 'value',
                nested: {
                    ref: '$input'
                },
                template: '${input}'
            };

            const result = parameterResolver.resolveObject(params, context);

            expect(result).toEqual({
                data: { userId: 123 },
                static: 'value',
                nested: {
                    ref: { userId: 123 }
                },
                template: { userId: 123 } // Should be object now due to exact match fix
            });
        });
    });
});
