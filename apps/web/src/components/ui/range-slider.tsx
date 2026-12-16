import type { ComponentProps } from 'react'
import styles from './range-slider.module.css'

type SliderProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'min' | 'max'> & {
  min: number
  max: number
  value: number
}

export function RangeSlider({ min, max, value, ...props }: SliderProps) {
  const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      className={styles.slider}
      style={{
        backgroundImage: `linear-gradient(to right, var(--primary) ${percentage}%, var(--border) ${percentage}%)`,
      }}
    />
  )
}
