import type {
  AgentDefinition,
  AgentActionDefinition,
  AgentIntentDefinition,
  AgentFlow,
} from "@evolutese/runtime";

/**
 * Fluent builder for `AgentDefinition`.
 *
 * @example
 * const def = defineAgent("greeter")
 *   .name("Greeter")
 *   .version("1.0.0")
 *   .action({ id: "send_greeting", connector: "mail", params: { ... } })
 *   .intent({ name: "greet", type: "workflow", steps: [{ id: "s1", action: "send_greeting" }] })
 *   .build();
 */
class AgentBuilder {
  private def: AgentDefinition;

  constructor(id: string) {
    this.def = {
      id,
      name: id,
      version: "1.0.0",
      actions: [],
      intents: [],
      flows: {},
    };
  }

  name(name: string): this {
    this.def.name = name;
    return this;
  }

  version(v: string): this {
    this.def.version = v;
    return this;
  }

  description(d: string): this {
    this.def.description = d;
    return this;
  }

  /** Add a single action definition. */
  action(def: AgentActionDefinition): this {
    this.def.actions.push(def);
    return this;
  }

  /** Add a single intent definition. */
  intent(def: AgentIntentDefinition): this {
    (this.def.intents ??= []).push(def);
    return this;
  }

  /** Add a named flow that intents can reference by name. */
  flow(name: string, def: AgentFlow): this {
    (this.def.flows ??= {})[name] = def;
    return this;
  }

  /** Returns the fully-constructed, immutable `AgentDefinition`. */
  build(): AgentDefinition {
    return {
      ...this.def,
      actions: [...this.def.actions],
      intents: this.def.intents ? [...this.def.intents] : [],
      flows:   this.def.flows ? { ...this.def.flows } : {},
    };
  }
}

/**
 * Start building a programmatic agent definition.
 *
 * @param id  The unique agent id (e.g. `"greeter"`).
 */
export function defineAgent(id: string): AgentBuilder {
  return new AgentBuilder(id);
}
