import type { ReactElement } from 'react'

const SearchIcon = ({ size = 14 }: { size?: number }): ReactElement => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
    >
        <circle
            cx="6.25"
            cy="6.25"
            r="4"
            stroke="currentColor"
            strokeWidth="1.1"
        />
        <path
            d="M9.25 9.25L12 12"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
        />
    </svg>
)

export default SearchIcon
