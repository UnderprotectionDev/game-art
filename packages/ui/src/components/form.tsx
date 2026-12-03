import { createFormHook, createFormHookContexts } from "@tanstack/react-form";

import { Field, FieldDescription, FieldError, FieldLabel } from "./field";

const { fieldContext, formContext } = createFormHookContexts();

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Field, FieldLabel, FieldDescription, FieldError },
  formComponents: {},
});
