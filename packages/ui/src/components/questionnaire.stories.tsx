import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";

import { StorySection } from "../storybook/state-grid";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "./questionnaire";

/*
 * No Paper card. Choices use the Radio Group option card recipe, the input
 * uses the Input well, shortcuts the Kbd keycap and actions the Button card.
 */
const meta = {
  title: "Components/Questionnaire",
  component: Questionnaire,
} satisfies Meta;
export default meta;

export const Default: StoryObj = {
  render: () => (
    <Questionnaire className="w-96" shortcuts="letters">
      <QuestionnaireProgress />
      <QuestionnaireItem name="background">
        <QuestionnaireTitle>Preview background</QuestionnaireTitle>
        <QuestionnaireDescription>
          Pick the background used while reviewing frames.
        </QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="dark" defaultChecked>
            Dark preview background
            <QuestionnaireChoiceDescription>
              Best for glows and light outlines.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice value="light">
            Light preview background
            <QuestionnaireChoiceDescription>
              Shows dark outlines and shadows.
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
        </QuestionnaireChoices>
        <QuestionnaireError />
      </QuestionnaireItem>
      <QuestionnaireItem name="name">
        <QuestionnaireTitle>Project name</QuestionnaireTitle>
        <QuestionnaireInput placeholder="Fox Tinkerer" />
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireSkip />
        <QuestionnaireNext />
        <QuestionnaireSubmit />
      </QuestionnaireActions>
    </Questionnaire>
  ),
};

/* Choice states: unchecked, checked (radio and checkbox), invalid, disabled. */
export const ChoiceStates: StoryObj = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const checked = canvas.getByRole("checkbox", {
      name: /^Checked$/u,
    });
    const unchecked = canvas.getByRole("checkbox", {
      name: /^Unchecked$/u,
    });
    await expect(checked).toBeChecked();
    const indicator = checked.parentElement?.querySelector(
      "[data-slot=questionnaire-choice-indicator]"
    );
    const check = indicator?.querySelector(
      "[data-slot=questionnaire-choice-indicator-check]"
    );
    await expect(indicator).toBeInTheDocument();
    if (!indicator || !check) {
      throw new Error("Questionnaire choice indicator is missing");
    }
    const style = getComputedStyle(indicator);
    await expect(style.width).toBe("16px");
    await expect(style.height).toBe("16px");
    await expect(style.borderTopWidth).toBe("0px");
    await expect(getComputedStyle(check).width).toBe("12px");
    await expect(check).toHaveAttribute("stroke-width", "3");
    await userEvent.click(unchecked);
    await expect(unchecked).toBeChecked();
    await userEvent.click(unchecked);
    await expect(unchecked).not.toBeChecked();
    unchecked.blur();
  },
  render: () => (
    <div className="flex w-96 flex-col gap-6">
      <StorySection title="Radio · unchecked / checked / disabled">
        <Questionnaire>
          <QuestionnaireItem name="radio">
            <QuestionnaireChoices>
              <QuestionnaireChoice value="a">Unchecked</QuestionnaireChoice>
              <QuestionnaireChoice value="b" defaultChecked>
                Checked
              </QuestionnaireChoice>
              <QuestionnaireChoice value="c" disabled>
                Disabled
              </QuestionnaireChoice>
            </QuestionnaireChoices>
          </QuestionnaireItem>
        </Questionnaire>
      </StorySection>
      <StorySection title="Checkbox · multiple">
        <Questionnaire>
          <QuestionnaireItem name="checkbox" multiple>
            <QuestionnaireChoices>
              <QuestionnaireChoice value="a" defaultChecked>
                Checked
              </QuestionnaireChoice>
              <QuestionnaireChoice value="b">Unchecked</QuestionnaireChoice>
            </QuestionnaireChoices>
          </QuestionnaireItem>
        </Questionnaire>
      </StorySection>
      <StorySection title="Invalid">
        <Questionnaire>
          <QuestionnaireItem name="invalid" invalid required>
            <QuestionnaireChoices>
              <QuestionnaireChoice value="a">Option</QuestionnaireChoice>
            </QuestionnaireChoices>
            <QuestionnaireError />
          </QuestionnaireItem>
        </Questionnaire>
      </StorySection>
    </div>
  ),
};
