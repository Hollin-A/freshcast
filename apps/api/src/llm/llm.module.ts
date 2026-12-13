import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { type Env, readKillSwitches } from "../config/env.schema.js";
import { SecretsModule } from "../secrets/secrets.module.js";
import { AnthropicAdapter } from "./anthropic.adapter.js";
import { LlmAdapter } from "./llm-adapter.js";
import { LLM_CONFIG, llmConfigFromEnv } from "./llm.config.js";
import { LlmService } from "./llm.service.js";

/**
 * Claude for feature modules: import it and inject `LlmService`. Tests
 * replace the adapter with a scripted fake, so nothing touches the network:
 * `overrideProvider(LlmAdapter).useValue(new FakeLlmAdapter())`, or
 * `createE2eApp({ llm })` in e2e tests.
 */
@Module({
  imports: [SecretsModule],
  providers: [
    {
      provide: LLM_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => llmConfigFromEnv(readKillSwitches(config)),
    },
    { provide: LlmAdapter, useClass: AnthropicAdapter },
    LlmService,
  ],
  exports: [LlmService],
})
export class LlmModule {}
