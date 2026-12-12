import { expect, it } from "vitest";
import { followupReport } from "../features/followup/followup-report";
const result = { courses: 2, pre: 10, post: 8, followup: 5, excludedForReview: 0, matches: [{category:"Knowledge",subcategory:"Ecology"}], comparisons: [{category:"Knowledge",subcategory:"Ecology",pre:50,post:60,followup:null,preN:10,postN:8,followupN:0,issue:"Pendiente"}], categories: [{category:"Knowledge",pre:50,post:60,followup:null,issue:"Pendiente"}] };
it("shows the selected moments and preserves missing values in the report", () => {
 const report = followupReport(result, false, "Observación");
 const chart = report.template.blocks.find(block => block.id === "subcategories");
 expect(chart?.type === "chart" && chart.series.map(item => item.key)).toEqual(["pre", "followup"]);
 expect(report.data.series.subcategories?.[0]?.followup).toBeNull();
 expect(report.data.tables.subcategories?.[0]?.bases).toBe("Pre 10 · Post-post 0");
 expect(report.data.texts.commentary).toBe("Observación");
 const withPost = followupReport(result, true, "");
 const chartWithPost = withPost.template.blocks.find(block => block.id === "subcategories");
 expect(chartWithPost?.type === "chart" && chartWithPost.series.map(item => item.key)).toEqual(["pre", "post", "followup"]);
});
