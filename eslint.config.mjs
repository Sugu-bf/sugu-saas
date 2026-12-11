import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Icônes : une seule source, `@/components/icons` (Hugeicons).
    rules: {
      "no-restricted-imports": ["error", {
        paths: [
          { name: "lucide-react", message: "Importer les icônes depuis @/components/icons." },
          { name: "@hugeicons/core-free-icons", message: "Exposer l'icône dans @/components/icons puis l'importer de là." },
        ],
      }],
    },
  },
  {
    files: ["src/components/icons/**"],
    rules: { "no-restricted-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Static assets & generated files:
    "public/**",
    "report/**",
  ]),
]);

export default eslintConfig;
