/** A neutral starting point for anyone opening the app without a planner file. */
const every = [0, 1, 2, 3, 4, 5, 6];

export const starter = {
  planner: 1,
  docs: [
    {
      c: "config",
      id: "main",
      data: {
        hours: [8, 8, 8, 8, 8, 0, 4],
        fixed: [0, 0, 0, 0, 0, 0, 0],
        fixedName: [],
        kinds: ["sell", "sell", "build", "sell", "build", "", "side"],
        outreach: [0, 1, 3],
        touches: 10,
        weekTalks: 5,
        lifePerDay: 3,
        rhythm: every.map((d) => ({ title: d === 5 ? "Day off" : "Work day", note: "" })),
        habits: [{ id: "read", name: "Read for 20 minutes", days: every }],
        blockers: ["Ran out of time", "Got pulled into other work", "Didn't know where to start"],
        areas: [
          { id: "health", name: "Health", aim: "" },
          { id: "family", name: "Family", aim: "" },
          { id: "work", name: "Work", aim: "" },
        ],
        quarters: [],
        months: [],
        rules: [],
        off: {},
      },
    },
    { c: "goals", id: "talks", data: { name: "Buyer conversations", target: 200, value: 0, order: 0, auto: "talks" } },
  ],
};
