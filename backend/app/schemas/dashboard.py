"""Administration dashboard figures; each section is present only with its permission."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

SeriesKey = Literal["inquiries", "publications", "subscribers", "applications"]
ActivityKind = Literal["inquiry", "application", "publication", "offer", "subscriber", "campaign"]


class FlowMetric(BaseModel):
    """Records received during the period and during the same number of days just before it."""

    current: int
    previous: int


class StockMetric(BaseModel):
    """Records currently in a state; `added` entered it during the period, when that is known."""

    total: int
    added: int | None = None


class DashboardMetrics(BaseModel):
    inquiries: FlowMetric | None = None
    publications: StockMetric | None = None
    subscribers: StockMetric | None = None
    offers: StockMetric | None = None
    applications: FlowMetric | None = None


class DashboardSeries(BaseModel):
    """Daily counts aligned with `Dashboard.dates`, days without activity included as zero."""

    key: SeriesKey
    values: list[int]


class DashboardPending(BaseModel):
    inquiries: int | None = None
    applications: int | None = None
    drafts: int | None = None


class DashboardActivity(BaseModel):
    """An event already recorded by a module. `label` and `context` depend on `kind`."""

    kind: ActivityKind
    id: UUID
    label: str
    context: str | None = None
    at: datetime


class Dashboard(BaseModel):
    days: int
    dates: list[date]
    metrics: DashboardMetrics
    series: list[DashboardSeries]
    pending: DashboardPending
    activity: list[DashboardActivity]
