import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Enforce the "no any" rule from CLAUDE.md across the app too.
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // FR-34 guard: recruiter/manager-facing routers read reps ONLY through the rep-access
    // chokepoint (src/server/access/rep-access.ts), never via Prisma directly.
    files: ["src/server/trpc/routers/candidate.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.property.name='prisma']",
          message:
            "Recruiter/manager routers must not query Prisma directly. Use src/server/access/rep-access.ts (showcased-only).",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
