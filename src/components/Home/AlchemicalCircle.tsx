import { Component } from 'preact';

/** The approved geometric transmutation seal, with independently rotating rings. */
export class AlchemicalCircle extends Component {
    render() {
        return (
            <svg class="alchemical-circle" viewBox="0 0 240 240" fill="none"
                stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
                <g class="alchemical-outer">
                    <circle cx="120" cy="120" r="112" />
                    <circle cx="120" cy="120" r="105" />
                    <circle cx="120" cy="120" r="89" opacity=".55" />
                    <g opacity=".55">
                        <path d="M120 8v14M232 120h-14M120 232v-14M8 120h14" />
                        <path d="m41 41 10 10m158-10-10 10m10 158-10-10M41 199l10-10" />
                    </g>
                    <path d="M114 26l6-9 6 9zM114 214l6 9 6-9zM26 114l-9 6 9 6zM214 114l9 6-9 6z" />
                </g>
                <g class="alchemical-inner">
                    <path d="M120 32 196 164H44Z" />
                    <rect x="64" y="64" width="112" height="112" transform="rotate(45 120 120)" opacity=".55" />
                    <circle cx="120" cy="120" r="43" />
                    <circle cx="120" cy="120" r="28" strokeWidth=".7" />
                    <path d="M120 77V163M77 120H163" strokeWidth=".7" />
                </g>
                {/* The central diamond and dot remain stationary behind the title. */}
                <path d="M120 105 135 120 120 135 105 120Z" />
                <circle cx="120" cy="120" r="3" fill="currentColor" />
            </svg>
        );
    }
}
