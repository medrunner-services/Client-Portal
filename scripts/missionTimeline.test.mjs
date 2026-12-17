import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { DateOnly } from "@medrunner/api-sdk";
import * as dates from "date-fns";
import ts from "typescript";
import { it } from "vitest";
import { computed, ref } from "vue";

// Exercise the widget's real handlers without mounting ECharts or making HTTP requests.
const source = readFileSync(new URL("../src/components/Dashboard/Charts/ChartEmergencyTimeline.vue", import.meta.url), "utf8");
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const code = section("function generatePeriodDates()", "function generateDateLabels()")
    + section("function generateChartData(", "onMounted(")
    + section("async function updateDateSelector(", "</script>");

it("presets populate dates, Custom retains them, edits apply, and Clear requests full daily history", async () => {
    const calls = [];
    const days = [
        { date: "2020-01-01", client: 2, responder: 2, dispatch: 0, other: 0 },
        { date: "2020-01-02", client: 0, responder: 0, dispatch: 0, other: 0 },
        { date: "2020-01-03", client: 1, responder: 0, dispatch: 1, other: 0 },
    ].map(day => ({ ...day, date: DateOnly.parse(day.date) }));
    const state = {
        ...dates,
        Date,
        Math,
        ref,
        millisecondsInDay: 86400000,
        daySelector: ref(7),
        startDateSelector: ref(),
        endDateSelector: ref(),
        startDate: ref(new Date()),
        endDate: ref(new Date()),
        periodDates: ref([]),
        showDateSelector: ref(true),
        errorLoading: ref(""),
        loading: ref(false),
        totalNumberOfEmergencies: ref(0),
        emergenciesPerPeriod: ref([]),
        responderMissionsPerPeriod: ref([]),
        dispatchMissionsPerPeriod: ref([]),
        otherMissionsPerPeriod: ref([]),
        fetchMissionTimeline: async (...args) => {
            calls.push(args);
            return days;
        },
        generateDateLabels() {},
        updateChartSeries() {},
        t: value => value,
        errorPresentation(error) { throw error; },
    };
    state.groupingMode = computed(() => {
        const difference = dates.differenceInDays(state.endDate.value, state.startDate.value);
        return difference < 60 ? "daily" : difference < 179 ? "weekly" : "monthly";
    });
    vm.createContext(state);
    vm.runInContext(ts.transpile(code), state);
    await state.updateDateSelector();
    const preset = [...calls.at(-1)];
    assert.equal(preset[0], dates.format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd"));
    assert.equal(preset[1], dates.format(new Date(), "yyyy-MM-dd"));
    state.showDateSelector.value = true;
    state.daySelector.value = -1;
    await state.updateDateSelector();
    assert.equal(calls.length, 1);
    assert.deepEqual([state.startDateSelector.value, state.endDateSelector.value], preset);
    assert.equal(state.showDateSelector.value, true);
    await state.updateDateSelector({ start: "2020-01-01", end: "2020-01-03" });
    assert.equal(state.daySelector.value, -1);
    assert.equal(state.showDateSelector.value, true);
    const series = state.generateChartData(days);
    assert.deepEqual(JSON.parse(JSON.stringify(series)), source.includes("responderSeriesData") ? [[2, 0, 0], [0, 0, 1], [0, 0, 0]] : [2, 0, 1]);
    await state.updateDateSelector({ start: "", end: "" });
    assert.deepEqual(calls.at(-1), [undefined, undefined]);
    assert.equal(dates.format(state.startDate.value, "yyyy-MM-dd"), "2020-01-01");
    // A slow earlier response cannot overwrite a newer range.
    let finish;
    state.fetchMissionTimeline = () => new Promise((resolve) => {
        finish = resolve;
    });
    const old = state.updateDateSelector({ start: "2021-01-01", end: "2021-01-03" });
    state.fetchMissionTimeline = async () => days;
    await state.updateDateSelector({ start: "2020-01-01", end: "2020-01-03" });
    finish([]);
    await old;
    assert.equal(dates.format(state.startDate.value, "yyyy-MM-dd"), "2020-01-01");
});
