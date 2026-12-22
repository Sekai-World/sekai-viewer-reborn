import { describe, expect, it } from "vitest";
import type { Poll } from "#lib/polls/polls.js";
import { formOf, inputOf, newOption, toLocalInput } from "./poll-form.js";

const poll: Poll = {
  id: "p1",
  title: { en: "What next?", ja: "次は?" },
  opensAt: "2026-12-20T00:00:12.345Z",
  closesAt: "2026-12-30T00:00:59.999Z",
  options: [
    { id: "a", text: { en: "A" }, votes: 3 },
    { id: "b", text: { en: "B" }, votes: 0 }
  ]
};

describe("the poll form", () => {
  it("sends an untouched poll as it was, to the millisecond", () => {
    expect(inputOf(formOf(poll, 0), poll)).toEqual({
      title: poll.title,
      opensAt: poll.opensAt,
      closesAt: poll.closesAt,
      options: [
        { id: "a", text: { en: "A" } },
        { id: "b", text: { en: "B" } }
      ]
    });
  });

  it("sends changed times, texts and options", () => {
    const form = formOf(poll, 0);
    form.closesAt = toLocalInput(Date.parse("2027-01-02T03:04:00Z"));
    form.title.ja = " ";
    form.title.ko = " 다음은? ";
    form.options.push({ ...newOption(), text: { ...newOption().text, en: "C" } });
    expect(inputOf(form, poll)).toMatchObject({
      title: { en: "What next?", ko: "다음은?" },
      closesAt: "2027-01-02T03:04:00.000Z",
      options: [{ id: "a" }, { id: "b" }, { text: { en: "C" } }]
    });
    expect(inputOf(form, poll)?.title).not.toHaveProperty("ja");
  });

  it("waits until English, the times and two options are there", () => {
    const now = Date.parse("2026-12-22T00:00:00Z");
    const form = formOf(null, now);
    expect(inputOf(form, null)).toBeNull();
    form.title.en = "Q";
    form.options[0]!.text.en = "A";
    expect(inputOf(form, null)).toBeNull();
    form.options[1]!.text.en = "B";
    expect(inputOf(form, null)).toMatchObject({ opensAt: "2026-12-22T00:00:00.000Z" });
    form.closesAt = form.opensAt;
    expect(inputOf(form, null)).toBeNull();
    form.closesAt = "";
    expect(inputOf(form, null)).toBeNull();
  });
});
