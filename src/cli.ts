import { Command } from "commander";
import { translate } from "./translator.js";
import { TranslationError } from "./types.js";

// Read version from package.json at build time (tsup inlines it)
const VERSION = "1.0.0";

const program = new Command();

program
  .name("njs-translate")
  .version(VERSION)
  .description(
    "Translate text to one or more languages via Google Translate.\nOutputs a JSON object keyed by language code."
  )
  .argument("<text>", "Text to translate")
  .requiredOption(
    "--to <langs>",
    "Comma-separated target language codes, e.g. en,de,fr"
  )
  .option(
    "--from <lang>",
    "Source language code, or 'auto' to let Google detect it",
    "auto"
  )
  .option(
    "--delay <ms>",
    "Milliseconds to wait between consecutive requests (increase to avoid rate limiting)",
    "150"
  )
  .option("--pretty", "Pretty-print the JSON output")
  .addHelpText(
    "after",
    `
Examples:
  $ njs-translate "Hello, world!" --to bg,de,fr
  $ njs-translate "Guten Morgen" --from de --to en,fr --pretty
  $ njs-translate "Привет" --from ru --to en --delay 0`
  )
  .action(
    async (
      text: string,
      opts: {
        to: string;
        from: string;
        delay: string;
        pretty?: boolean;
      }
    ) => {
      const targets = opts.to
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean);

      if (targets.length === 0) {
        process.stderr.write(
          "Error: --to requires at least one language code\n"
        );
        process.exit(1);
      }

      const delayMs = Number(opts.delay);
      if (isNaN(delayMs) || delayMs < 0) {
        process.stderr.write(
          "Error: --delay must be a non-negative number\n"
        );
        process.exit(1);
      }

      try {
        const result = await translate(text, {
          from: opts.from,
          to: targets,
          delay: delayMs,
          onError: "fallback",
        });

        const json = opts.pretty
          ? JSON.stringify(result, null, 2)
          : JSON.stringify(result);

        process.stdout.write(json + "\n");
      } catch (err) {
        if (err instanceof TranslationError) {
          process.stderr.write(
            `TranslationError [${err.lang}]: ${err.message}\n`
          );
        } else {
          process.stderr.write(
            `Error: ${err instanceof Error ? err.message : String(err)}\n`
          );
        }
        process.exit(1);
      }
    }
  );

program.parseAsync(process.argv).catch((err: unknown) => {
  process.stderr.write(
    `Fatal: ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
