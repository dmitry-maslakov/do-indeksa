import type { Signal } from "../contracts";
import { examGain } from "./exam-gain";
import { repeatDue } from "./repeat-due";

export const signals: Signal[] = [examGain, repeatDue];
