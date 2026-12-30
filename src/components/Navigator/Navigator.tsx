import { LocationProvider } from 'preact-iso';
import { Component, createRef, RefObject, VNode } from 'preact';
import { MdOutlineKeyboardArrowLeft, MdOutlineKeyboardArrowRight, MdPublic, MdSettings, MdCastle } from 'react-icons/md';
import { NavigatorButton, NavigatorButtonSize } from './Button/NavigatorButton';
import { NavigatorSlot, NavigatorSlotType } from './Slot/NavigatorSlot';

import { appPath } from '../../common/appPath';
import { LandscapePosition, PortraitPosition } from '../../common/navigationSettings';

import './Navigator.css'

interface Props {
    size: NavigatorSize;
    position: PortraitPosition | LandscapePosition;
}

interface State {
    showLabels: boolean;
}

export interface NavigatorInterface {
    small: RefObject<Navigator>, 
    large: RefObject<Navigator>
}

export enum NavigatorSize {
    SMALL,
    LARGE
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

    getNavigator() {
        if (this.props.size === NavigatorSize.SMALL) {
            // Point inward to reveal labels, and back towards the anchor to hide them.
            const pointsRight = (this.props.position === 'left') !== this.state.showLabels;
            return (
                <div class={`navigator navigator-small navigator-${this.props.position}${this.state.showLabels ? ' navigator-show-labels' : ''}`}>
                    <div class="navigator-scroll">
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.EXTRA} ref={this.extraRef} />
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.MAIN} ref={this.mainRef} >
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><MdCastle/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Links" onClick={() => this.navigateTo('links')}><MdPublic/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Settings" onClick={() => this.navigateTo('settings')}><MdSettings/></NavigatorButton>
                            <div class="separator separator-small" aria-hidden="true" />
                            <NavigatorButton toggle label={this.state.showLabels ? "Hide navigation labels" : "Show navigation labels"}
                                expanded={this.state.showLabels} size={NavigatorButtonSize.SMALL} onClick={this.toggleLabels}>
                                {pointsRight ? <MdOutlineKeyboardArrowRight /> : <MdOutlineKeyboardArrowLeft />}
                            </NavigatorButton>
                        </NavigatorSlot>
                    </div>
                </div>      
            )
        } else {
            return (
                <div class={`navigator navigator-large navigator-${this.props.position}`}>
                    <div class="navigator-scroll">
                        <NavigatorSlot size={NavigatorButtonSize.LARGE} type={NavigatorSlotType.MAIN} ref={this.mainRef} >
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Settings" onClick={() => this.navigateTo('settings')}><MdSettings/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Links" onClick={() => this.navigateTo('links')}><MdPublic/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><MdCastle/></NavigatorButton>
                        </NavigatorSlot>
                        <NavigatorSlot size={NavigatorButtonSize.LARGE} type={NavigatorSlotType.EXTRA} ref={this.extraRef} />
                    </div>
                </div>
            )
        }
    }

    render() { 
        return this.getNavigator();
    }
}