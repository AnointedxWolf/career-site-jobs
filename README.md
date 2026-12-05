# Career Site Jobs

**Website: https://anointedxwolf.github.io/career-site-jobs/**

Job postings straight from employers' own career sites: 1.8M+ open jobs from 40,000+ companies on Workday, Greenhouse, Lever, Ashby, iCIMS, Oracle, Workable, BambooHR, Paylocity, Recruitee and Personio, checked about once a day. Runs on [Apify](https://apify.com/trap_check/career-site-jobs): no code, or one API call.

```bash
curl -X POST "https://api.apify.com/v2/acts/trap_check~career-site-jobs/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"keywords":["data engineer"],"countries":["US"],"maxResults":100}'
```

One tool per job system, same data and price: [Workday](https://apify.com/trap_check/workday-jobs-api) · [Greenhouse](https://apify.com/trap_check/greenhouse-jobs-api) · [Lever](https://apify.com/trap_check/lever-jobs-api) · [Ashby](https://apify.com/trap_check/ashby-jobs-api) · [iCIMS](https://apify.com/trap_check/icims-jobs-api) · [Oracle](https://apify.com/trap_check/oracle-jobs-api) · [Workable](https://apify.com/trap_check/workable-jobs-api) · [BambooHR](https://apify.com/trap_check/bamboohr-jobs-api) · [Paylocity](https://apify.com/trap_check/paylocity-jobs-api) · [Recruitee](https://apify.com/trap_check/recruitee-jobs-api) · [Personio](https://apify.com/trap_check/personio-jobs-api)

$3 per 1,000 jobs on Apify's free plan, down to $2.10 on paid plans.

We respect robots.txt: we only read career sites whose robots.txt allows it, and re-check each site every week. If a company asks crawlers to stay away, its jobs aren't in the index.

This repository holds the website: static pages in `docs/`, served by GitHub Pages. Not affiliated with any of the job systems named above.
