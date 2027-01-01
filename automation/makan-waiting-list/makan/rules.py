"""Who is asked, how many at once and for how long. No database, no clock: everything comes in as an argument."""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta


@dataclass(frozen=True)
class Round:
    size: int  # how many people are asked at the same time
    window: int  # minutes they have to answer


@dataclass(frozen=True)
class Slot:
    clinician_id: int
    starts: datetime  # in the clinic's time zone
    ends: datetime


@dataclass(frozen=True)
class Person:
    """One place on the waiting list, with what matters for choosing."""

    id: int
    patient_id: int
    minutes: int
    since: datetime
    clinician_id: int | None = None
    clinicians: tuple[int, ...] = ()  # the doctors who offer this service
    urgent: bool = False
    from_day: date | None = None
    to_day: date | None = None
    weekdays: tuple[int, ...] | None = None
    from_time: time = time(0)
    to_time: time = time(23, 59)
    notice: int = 60
    has_appointment: datetime | None = None


def plan(minutes_left: float) -> Round | None:
    """The less time there is, the more people are asked and the shorter they have."""
    if minutes_left > 24 * 60:
        return Round(2, 60)
    if minutes_left > 4 * 60:
        return Round(3, 20)
    if minutes_left > 90:
        return Round(4, 10)
    if minutes_left >= 40:
        return Round(6, 5)
    return None  # too late for messages; the reception can still phone


def misfit(p: Person, slot: Slot, now: datetime, window: int) -> str | None:
    """Why this person can't be offered this slot, or None."""
    day, starts, ends = slot.starts.date(), slot.starts, slot.starts + timedelta(minutes=p.minutes)
    if slot.clinician_id not in p.clinicians:
        return "service"
    if p.clinician_id and p.clinician_id != slot.clinician_id:
        return "doctor"
    if ends > slot.ends:
        return "length"
    if (p.from_day and day < p.from_day) or (p.to_day and day > p.to_day):
        return "day"
    if p.weekdays is not None and day.weekday() not in p.weekdays:
        return "weekday"
    any_evening = p.to_time >= time(23, 59)
    if starts.time() < p.from_time or (not any_evening and (ends.date() != day or ends.time() > p.to_time)):
        return "time"
    # They may answer in the last minute and still have to get here.
    if now + timedelta(minutes=window + p.notice) > starts:
        return "notice"
    if p.has_appointment and p.has_appointment <= starts:
        return "already_earlier"
    return None


def choose(people: list[Person], slot: Slot, now: datetime, round_: Round) -> list[Person]:
    """Urgent first, then whoever has waited longest. Nothing else counts."""
    fit = [p for p in people if misfit(p, slot, now, round_.window) is None]
    return sorted(fit, key=lambda p: (not p.urgent, p.since, p.id))[: round_.size]


def because(p: Person, now: datetime) -> list[list]:
    """The reasons the reception sees beside a name."""
    out: list[list] = [["urgent"]] if p.urgent else []
    out.append(["waited", max(0, (now - p.since).days)])
    if p.clinician_id:
        out.append(["asked_for_doctor"])
    if p.has_appointment:
        out.append(["moves_up", p.has_appointment.isoformat()])
    return out


def quiet_until(now: datetime, quiet_from: time, quiet_to: time) -> datetime | None:
    """When messages may be sent again, or None if they may be sent now. `now` is in the clinic's time zone."""
    if quiet_from == quiet_to:
        return None
    t = now.time()
    overnight = quiet_from > quiet_to
    if not (t >= quiet_from or t < quiet_to if overnight else quiet_from <= t < quiet_to):
        return None
    day = now.date() + timedelta(days=1 if overnight and t >= quiet_from else 0)
    return datetime.combine(day, quiet_to, now.tzinfo)
