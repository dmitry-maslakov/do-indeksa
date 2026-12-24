import { defineConfig } from "@content-collections/core";
import {
  admissions,
  programs,
} from "./src/features/admission/admission-collections";
import {
  admissionYears,
  exams,
  faculties,
  tasks,
  tests,
  topics,
} from "./src/features/catalog/catalog-collections";
import { methods, theories } from "./src/features/theory/theory-collections";
import { variants } from "./src/features/variants/variant-collections";

export default defineConfig({
  content: [
    topics,
    tasks,
    faculties,
    admissionYears,
    tests,
    exams,
    programs,
    admissions,
    variants,
    theories,
    methods,
  ],
});
