import { createContext, RefObject } from 'preact';
import { Navigator } from '../Navigator';

export interface NavigatorContextType {
    navigator?: RefObject<Navigator>;
}

export const NavigatorContext = createContext<NavigatorContextType>({});
