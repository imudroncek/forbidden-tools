import { Component } from 'preact';
import './ProgressOverlay.css';

interface Props {
    visible: boolean;
}

/** Show the rune-circle animation while the generator prepares its results. */
export class ProgressOverlay extends Component<Props> {
    render() {
        return (
            <div hidden={!this.props.visible} class="overlay bellefair-regular" role="status">
                <div class="conjuring-content">
                    <svg class="conjuring-circle" viewBox="0 0 220 220" fill="none" aria-hidden="true">
                        {/* Two rings turn in opposite directions around a stationary central rune. */}
                        <g class="conjuring-outer" stroke="currentColor" strokeWidth="1.5">
                            <circle cx="110" cy="110" r="95" opacity=".8" />
                            <circle cx="110" cy="110" r="69" opacity=".65" />
                            <g strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M105 19v18m0-16 10 5-10 5" />
                                <path transform="rotate(45 110 110)" d="M104 19l11 18m0-18-11 18" />
                                <path transform="rotate(90 110 110)" d="M109 19v18m0-9-7-6m7 6 7-6" />
                                <path transform="rotate(135 110 110)" d="M103 35l12-16m-12 0 12 16m-6-8v10" />
                                <path transform="rotate(180 110 110)" d="M104 19v18l12-9z" />
                                <path transform="rotate(225 110 110)" d="M105 19v18m0-15 10 6-10 6" />
                                <path transform="rotate(270 110 110)" d="M104 20l12 8-12 8m6-16v16" />
                                <path transform="rotate(315 110 110)" d="M105 19v18m0-7 11-11" />
                            </g>
                            <g fill="currentColor" stroke="none">
                                {Array.from({length: 8}, (_, index) =>
                                    <circle key={index} cx="110" cy="27" r="1.5"
                                        transform={`rotate(${22.5 + index * 45} 110 110)`} />
                                )}
                            </g>
                        </g>
                        <g class="conjuring-inner" stroke="currentColor" strokeWidth="1.2">
                            <circle cx="110" cy="110" r="61" strokeDasharray="3 7" />
                            <path d="M110 52 160 139 60 139Z" opacity=".7" />
                            <path d="M110 168 160 81 60 81Z" opacity=".7" />
                        </g>
                        <g class="conjuring-centre" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
                            <path d="M110 83 126 110 110 137 94 110Z" />
                            <path d="M110 83v54m-16-27h32" />
                            <circle cx="110" cy="110" r="4" fill="currentColor" />
                        </g>
                    </svg>
                    <p>Conjuring</p>
                </div>
            </div>
        );
    }
}
