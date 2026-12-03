import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Questionnaire,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireItem,
  QuestionnaireTitle,
} from "./questionnaire";

const meta = {
  title: "Components/Questionnaire",
  component: Questionnaire,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Questionnaire className="w-80">
      <QuestionnaireItem name="example">
        <QuestionnaireTitle>Choose a color</QuestionnaireTitle>
        <QuestionnaireDescription>Select an option.</QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="red">Red</QuestionnaireChoice>
          <QuestionnaireChoice value="blue">Blue</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
    </Questionnaire>
  ),
};
