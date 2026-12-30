import { LocationProvider } from 'preact-iso';
import { Component, createRef, VNode } from 'preact';
import { MdOutlineKeyboardArrowLeft, MdOutlineKeyboardArrowRight, MdPublic, MdSettings, MdCastle } from 'react-icons/md';
import { NavigatorButton } from './Button/NavigatorButton';
import { NavigatorSlot, NavigatorSlotType } from './Slot/NavigatorSlot';

import { appPath } from '../../common/appPath';
import { NavigationPosition } from '../../common/navigationSettings';

import './Navigator.css'

interface Props {
    position: NavigationPosition;
}

interface State {
    showLabels: boolean;
}

export class Navigator extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            showLabels: false
        }
    }
    
    static contextType = LocationProvider.ctx;

    mainRef = createRef<NavigatorSlot>();
    extraRef = createRef<NavigatorSlot>();

    addChild(child: VNode<NavigatorButton>) {
        this.extraRef.current?.addChild(child);
    }

    setChildren(children: VNode<NavigatorButton>[]) {
        this.extraRef.current?.setChildren(children);
    }

    removeChildren() {
        this.extraRef.current?.removeChildren();
    }

    /** Toggle horizontal labels without hiding any navigation actions. */
    private toggleLabels = () => this.setState(state => ({showLabels: !state.showLabels}));

    navigateTo(page: string) {
        const path = appPath(page);
        const location = this.context;
        if (path !== location.path) {
            this.removeChildren();
            location.route(path);
        }
    }

    render() {
        // Point inward to reveal labels, and back towards the anchor to hide them.
        const pointsRight = (this.props.position === 'left') !== this.state.showLabels;
        return (
            <nav aria-label="Navigation" class={`navigator navigator-${this.props.position}${this.state.showLabels ? ' navigator-show-labels' : ''}`}>
                <div class="navigator-scroll">
                    <NavigatorSlot type={NavigatorSlotType.MAIN} ref={this.mainRef}>
                        <NavigatorButton label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><MdCastle /></NavigatorButton>
                        <NavigatorButton label="Links" onClick={() => this.navigateTo('links')}><MdPublic /></NavigatorButton>
                        <NavigatorButton label="Settings" onClick={() => this.navigateTo('settings')}><MdSettings /></NavigatorButton>
                        <div class="separator" aria-hidden="true" />
                        <NavigatorButton toggle label={this.state.showLabels ? "Hide navigation labels" : "Show navigation labels"}
                            expanded={this.state.showLabels} onClick={this.toggleLabels}>
                            {pointsRight ? <MdOutlineKeyboardArrowRight /> : <MdOutlineKeyboardArrowLeft />}
                        </NavigatorButton>
                    </NavigatorSlot>
                    <NavigatorSlot type={NavigatorSlotType.EXTRA} ref={this.extraRef} />
                </div>
            </nav>
        );
    }
}
