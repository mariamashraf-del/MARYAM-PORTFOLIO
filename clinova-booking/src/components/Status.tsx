import { statuses, type Status as Value } from '../store/bookings'
import s from './Status.module.css'
export default function Status({ value }: { value: Value }) { return <span className={s.status} data-status={value}>{statuses[value]}</span> }
