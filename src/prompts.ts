export type Prompt = { title: string; body: string }

export const PROMPTS: Prompt[] = [
  {
    title: 'Orders lakehouse',
    body: `A retailer runs its shop on a PostgreSQL database. Finance needs a revenue dashboard that is correct to the cent every morning, and the operations team wants to see today's orders with no more than 15 minutes of delay.

About 2 million orders a day. Orders change status several times and can be refunded up to 90 days later.

Design the pipeline from the database to both audiences.`,
  },
  {
    title: 'Clickstream at scale',
    body: `A mobile app sends 80,000 events per second at peak. Product analysts explore behaviour by session, and a recommendation model needs features that are less than a minute old.

Phones go offline and send events hours later. The app team adds new fields without warning.

Design ingestion, storage and serving.`,
  },
  {
    title: 'IoT predictive maintenance',
    body: `50,000 machines report 20 sensor readings every 10 seconds. Technicians must be alerted within 30 seconds when a reading looks dangerous, and data scientists need three years of history to train failure models.

Some sensors send duplicates or impossible values.

Design one platform for both needs.`,
  },
  {
    title: 'Warehouse migration',
    body: `A bank wants to leave an on-premises data warehouse with 4,000 tables, 1,200 nightly jobs and 300 reports. Regulators require that reported numbers do not change during the move, and that personal data is only visible to approved teams.

Design the target architecture and how you would move there without a big-bang switch.`,
  },
  {
    title: 'Multi-tenant SaaS analytics',
    body: `A B2B product with 3,000 customers wants to show each customer a dashboard of their own usage inside the product. The largest customer produces 40% of all data. No customer may ever see another's rows.

Dashboards should load in under two seconds.

Design the pipeline and the serving layer.`,
  },
  {
    title: 'Support assistant (RAG)',
    body: `A company wants an assistant that answers support questions from 200,000 documents: PDFs, wiki pages and past tickets. Documents change every day and some are restricted to certain departments.

Answers must cite their source, and the team needs to know whether quality gets better or worse over time.

Design ingestion, retrieval, serving and evaluation.`,
  },
]
