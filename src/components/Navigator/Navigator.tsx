import { LocationProvider } from 'preact-iso';
import { Component, createRef, RefObject, VNode } from 'preact';
import { MdOutlineKeyboardArrowUp, MdOutlineKeyboardArrowDown, MdPublic, MdImage, MdCastle } from 'react-icons/md';
import { GiBookPile } from 'react-icons/gi';
import { NavigatorButton, NavigatorButtonSize } from './Button/NavigatorButton';
import { NavigatorSlot, NavigatorSlotType } from './Slot/NavigatorSlot';

import { appPath } from '../../common/appPath';

import './Navigator.css'

interface Props {
    size: NavigatorSize;
}

interface State {
    style: string;
    extended: boolean;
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
            extended: false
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

    arrowClicked() {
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
                <div class={this.state.style}>
                    <div class="navigator-scroll">
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.EXTRA} ref={this.extraRef} />
                        <NavigatorSlot size={NavigatorButtonSize.SMALL} type={NavigatorSlotType.MAIN} ref={this.mainRef} >
                            <NavigatorButton ref={this.collapseButton} toggle label="Collapse navigation" hidden={!this.state.extended} size={NavigatorButtonSize.SMALL} onClick={() => this.arrowClicked()}><MdOutlineKeyboardArrowDown/></NavigatorButton>
                            <NavigatorButton ref={this.extendButton} toggle label="Expand navigation" hidden={this.state.extended} size={NavigatorButtonSize.SMALL} onClick={() => this.arrowClicked()}><MdOutlineKeyboardArrowUp/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Ruin generator" onClick={() => this.navigateTo('ruins')}><MdCastle/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><GiBookPile/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Links" onClick={() => this.navigateTo('links')}><MdPublic/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.SMALL} label="Background" onClick={() => this.navigateTo('background')}><MdImage/></NavigatorButton>
                        </NavigatorSlot>
                    </div>
                </div>      
            )
        } else {
            return (
                <div class={"navigator navigator-large"}>
                    <div class="navigator-scroll">
                        <NavigatorSlot size={NavigatorButtonSize.LARGE} type={NavigatorSlotType.MAIN} ref={this.mainRef} >
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Background" onClick={() => this.navigateTo('background')}><MdImage/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Links" onClick={() => this.navigateTo('links')}><MdPublic/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Saved ruins" onClick={() => this.navigateTo('saved-ruins')}><GiBookPile/></NavigatorButton>
                            <NavigatorButton size={NavigatorButtonSize.LARGE} label="Ruin generator" onClick={() => this.navigateTo('ruins')}><MdCastle/></NavigatorButton>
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