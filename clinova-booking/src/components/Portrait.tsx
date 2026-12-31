import type { Doctor } from '../data/doctors'
import s from './Portrait.module.css'

const base = `${import.meta.env.BASE_URL}images/`
export default function Portrait({ doctor, sizes, alt = '', className = '' }: { doctor: Doctor; sizes: string; alt?: string; className?: string }) {
  return <img className={`${s.portrait} ${className}`} src={`${base}${doctor.slug}-720.webp`} srcSet={`${base}${doctor.slug}-360.webp 360w, ${base}${doctor.slug}-720.webp 720w`} sizes={sizes} width={720} height={900} alt={alt} loading="lazy" decoding="async" />
}
