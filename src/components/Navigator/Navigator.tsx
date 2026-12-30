import { LocationProvider } from 'preact-iso';
import { Component, createRef, RefObject, VNode, JSX } from 'preact';
import { MdOutlineKeyboardArrowUp, MdOutlineKeyboardArrowDown, MdPublic, MdSettings, MdCastle } from 'react-icons/md';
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
    style: string;
    extended: boolean;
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

const defaultStyle = "navigator navigator-small";

export class Navigator extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            style: defaultStyle,
            extended: false,
            showLabels: false
        }
    }
    
    static contextType = LocationProvider.ctx;

    mainRef = createRef<NavigatorSlot>();
    extraRef = createRef<NavigatorSlot>();
    collapseButton = createRef<NavigatorButton>();
    extendButton = createRef<NavigatorButton>();

    addChild(child: VNode<NavigatorButton>) {
        this.extraRef.current?.addChild(child);
    }

    setChildren(children: VNode<NavigatorButton>[]) {
        this.extraRef.current?.setChildren(children);
    }

    removeChildren() {
        this.extraRef.current?.removeChildren();
    }

    private holdTimer?: ReturnType<typeof setTimeout>;
    private longPress = false;

    /** Holding the toggle reveals labels without changing the saved collapse state. */
    private startHold = (event: JSX.TargetedPointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0 || !event.isPrimary) return;
        this.longPress = false;
        event.currentTarget.setPointerCapture(event.pointerId);
        this.holdTimer = setTimeout(() => {
            this.longPress = true;
            this.setState({showLabels: true});
        }, 300);
    };

    private endHold = () => {
        clearTimeout(this.holdTimer);
        this.setState({showLabels: false});
    };

    componentWillUnmount() { clearTimeout(this.holdTimer); }

    arrowClicked() {
        if (this.longPress) {
            this.longPress = false;
            return;
        }
        const extended = this.state.extended;
        this.setState({
            style: `${defaultStyle} navigator-${extended ? "collapsed" : "extended"}`,
            extended: !extended
        });
        this.collapseButton.current?.switch();
        this.extendButton.current?.switch();
    }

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
            return (
                <div class={`${this.state.style} navigator-${this.props.position}${this.state.showLabels ? ' navigator-show-labels' : ''}`}>
                    <div class="navigator-scroll">
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.EXTRA} ref={this.extraRef} />
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.MAIN} ref={this.mainRef} >
                            <NavigatorButton ref={this.collapseButton} toggle label="Collapse navigation" hidden={!this.state.extended} size={NavigatorButtonSize.SMALL} onPointerDown={this.startHold} onPointerUp={this.endHold} onPointerCancel={this.endHold} onLostPointerCapture={this.endHold} onClick={() => this.arrowClicked()}><MdOutlineKeyboardArrowDown/></NavigatorButton>
                            <NavigatorButton ref={this.extendButton} toggle label="Expand navigation" hidden={this.state.extended} size={NavigatorButtonSize.SMALL} onPointerDown={this.startHold} onPointerUp={this.endHold} onPointerCancel={this.endHold} onLostPointerCapture={this.endHold} onClick={() => this.arrowClicked()}><MdOutlineKeyboardArrowUp/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><MdCastle/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Links" onClick={() => this.navigateTo('links')}><MdPublic/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Settings" onClick={() => this.navigateTo('settings')}><MdSettings/></NavigatorButton>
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