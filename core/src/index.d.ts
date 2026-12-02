export type DatePolicy = "any" | "today" | "tomorrow";
export interface FormController {
  refresh(): void;
  dispose(): void;
}
export declare function init(root: Document | Element): FormController;
