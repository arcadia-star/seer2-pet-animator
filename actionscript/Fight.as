package
{
    import flash.display.Loader;
    import flash.display.MovieClip;
    import flash.display.Sprite;
    import flash.events.Event;
    import flash.events.IOErrorEvent;
    import flash.external.ExternalInterface;
    import flash.net.URLRequest;
    import flash.system.ApplicationDomain;
    import flash.system.Security;
    import FighterActionType;

    public class Fight extends Sprite
    {
        private var mc:MovieClip;
        private var activeAnimationMC:MovieClip;
        private var currentState:String = FighterActionType.BLANK;
        private var isLoading:Boolean = false;

        // Skill VFX: armed before an attack, started once by that attack's first hit.
        private var armedEffect:Loader;
        private var armedEffectLoaded:Boolean = false;
        private var armedEffectHit:Boolean = false;
        private var effectLoader:Loader;
        private var effectMC:MovieClip;

        public function Fight()
        {
            Security.allowDomain("*");
            configureStage();
            setupExternalInterface();
            loadAnimation(loaderInfo.parameters.url || "default.swf");
        }

        private function configureStage():void
        {
            stage.scaleMode = loaderInfo.parameters.scale || "noScale";

            var offsetX:Number = Number(loaderInfo.parameters.offsetX) || 120;
            var offsetY:Number = Number(loaderInfo.parameters.offsetY) || 50;

            this.x = offsetX;
            this.y = offsetY;
            this.scaleX = Number(loaderInfo.parameters.scaleX) || 1;
            this.scaleY = Number(loaderInfo.parameters.scaleY) || 1;
        }

        private function setupExternalInterface():void
        {
            try
            {
                ExternalInterface.addCallback("setState", setState);
                ExternalInterface.addCallback("getState", getState);
                ExternalInterface.addCallback("getAvailableStates", getAvailableStates);
                ExternalInterface.addCallback("setOffset", setOffset);
                ExternalInterface.addCallback("updateScale", updateScale);
                ExternalInterface.addCallback("loadNewAnimation", loadNewAnimation);
                ExternalInterface.addCallback("armEffect", armEffect);
                ExternalInterface.addCallback("clearEffect", clearEffect);
            }
            catch (e:Error)
            {
                trace("External interface unavailable");
            }
        }

        private function loadAnimation(url:String):void
        {
            isLoading = true;
            var loader:Loader = new Loader();
            loader.contentLoaderInfo.addEventListener(Event.COMPLETE, function(e:Event):void
                {
                    initMovieClip(loader);
                    reportAnimationInfo();
                    setState(FighterActionType.IDLE);

                    // 延迟发送ready事件，确保labels完全初始化
                    once(Event.FRAME_CONSTRUCTED, function(frameEvent:Event):void
                    {
                        isLoading = false;
                        ExternalInterface.call("postMessage",
                                {
                                    type: 'petRenderCallbacksReady',
                                    instanceId: loaderInfo.parameters.instanceId
                                },
                                '*');
                    });
                });

            var finalUrl:String = url;
            var forceHttps:String = loaderInfo.parameters.forceHttps || "false";
            if (forceHttps === "true" && url.indexOf("http://") === 0)
            {
                finalUrl = url.replace("http://", "https://");
            }

            loader.load(new URLRequest(finalUrl));
        }

        private function setState(state:String):void
        {
            if (!mc)
            {
                trace('Error: not has mc');
                return;
            }
            if (state == currentState)
                return;
            if (activeAnimationMC)
            {
                activeAnimationMC.removeEventListener(Event.ENTER_FRAME, handleEnterFrame);
                activeAnimationMC.removeEventListener("hit", handleInternalHit);
                activeAnimationMC.stop();
                activeAnimationMC = null; // 清除引用
            }

            once(Event.FRAME_CONSTRUCTED, function(e:Event):void
                {
                    currentState = state;
                    initAnimateMovieClip(e);
                });
            mc.gotoAndStop(state);
        }

        private function setOffset(x:Number, y:Number):void
        {
            this.x = x;
            this.y = y;
        }
        
        private function updateScale(scaleX:Number, scaleY:Number):void {
            this.scaleX = scaleX;
            this.scaleY = scaleY;
            if (activeAnimationMC) {
                activeAnimationMC.scaleX = scaleX;
                activeAnimationMC.scaleY = scaleY;
            }
        }

        public function loadNewAnimation(url:String):void
        {
            trace("Loading new animation:", url);

            // 立即设置加载状态，防止在清理过程中获取到旧的states
            isLoading = true;

            // 清理当前的动画状态
            if (activeAnimationMC)
            {
                activeAnimationMC.removeEventListener(Event.ENTER_FRAME, handleEnterFrame);
                activeAnimationMC.removeEventListener("hit", handleInternalHit);
                activeAnimationMC.stop();
                activeAnimationMC = null;
            }

            clearEffect();

            // 清理当前的mc
            if (mc)
            {
                removeChild(mc);
                mc = null;
            }

            // 重置状态
            currentState = FighterActionType.BLANK;

            // 加载新的动画
            loadAnimation(url);
        }

        private function initMovieClip(loader:Loader):void
        {
            var domain:ApplicationDomain = loader.contentLoaderInfo.applicationDomain;
            try
            {
                mc = new (domain.getDefinition("pet") as Class)() as MovieClip;
                if (mc)
                {
                    addChild(mc);
                    trace("LoadedPet");
                }
                else
                {
                    trace("Error: 'pet' MovieClip definition not found in SWF");
                }
            }
            catch (e:Error)
            {
                trace("Error loading pet MovieClip:", e.message);
            }
        }

        private function initAnimateMovieClip(e:Event):void
        {
            if (mc.numChildren > 0)
            {
                activeAnimationMC = mc.getChildAt(0) as MovieClip;
                if (activeAnimationMC)
                {
                    activeAnimationMC.removeEventListener(Event.ENTER_FRAME, handleEnterFrame);
                    activeAnimationMC.removeEventListener("hit", handleInternalHit);
                    trace('setupEventListeners');
                    setupEventListeners(activeAnimationMC);
                }
                else
                {
                    trace('Error:no activeAnimationMC');
                }
            }
        }

        public function once(eventType:String, listener:Function):void
        {
            var wrapper:Function = function(e:Event):void
            {
                mc.removeEventListener(eventType, wrapper);
                listener(e);
            };
            mc.addEventListener(eventType, wrapper);
        }

        private function setupEventListeners(animateMC:MovieClip):void
        {
            animateMC.addEventListener("hit", handleInternalHit);
            animateMC.addEventListener(Event.ENTER_FRAME, handleEnterFrame);
        }

        /** Load a skill VFX SWF exporting an `effect` MovieClip; it plays on the next hit. */
        public function armEffect(url:String):void
        {
            disarmEffect();
            var loader:Loader = new Loader();
            armedEffect = loader;
            loader.contentLoaderInfo.addEventListener(Event.COMPLETE, function(e:Event):void
                {
                    if (armedEffect != loader)
                        return;
                    armedEffectLoaded = true;
                    if (armedEffectHit)
                        startEffect();
                });
            loader.contentLoaderInfo.addEventListener(IOErrorEvent.IO_ERROR, function(e:Event):void
                {
                    if (armedEffect == loader)
                        disarmEffect();
                });
            loader.load(new URLRequest(url));
        }

        public function clearEffect():void
        {
            disarmEffect();
            removeEffect();
        }

        private function disarmEffect():void
        {
            if (armedEffect)
            {
                try
                {
                    armedEffect.close();
                }
                catch (e:Error)
                {
                }
                armedEffect.unloadAndStop();
            }
            armedEffect = null;
            armedEffectLoaded = false;
            armedEffectHit = false;
        }

        private function startEffect():void
        {
            var loader:Loader = armedEffect;
            armedEffect = null;
            armedEffectLoaded = false;
            armedEffectHit = false;
            var effect:MovieClip;
            try
            {
                effect = new (loader.contentLoaderInfo.applicationDomain.getDefinition("effect") as Class)() as MovieClip;
            }
            catch (e:Error)
            {
                trace("Error loading effect MovieClip:", e.message);
            }
            if (!effect)
            {
                loader.unloadAndStop();
                return;
            }
            removeEffect();
            effectLoader = loader;
            effectMC = effect;
            addChild(effectMC);
            effectMC.gotoAndPlay(1);
            effectMC.addEventListener(Event.ENTER_FRAME, handleEffectFrame);
        }

        private function handleEffectFrame(e:Event):void
        {
            if (effectMC && effectMC.currentFrame == effectMC.totalFrames)
                removeEffect();
        }

        private function removeEffect():void
        {
            if (effectMC)
            {
                effectMC.removeEventListener(Event.ENTER_FRAME, handleEffectFrame);
                effectMC.stop();
                if (effectMC.parent)
                    effectMC.parent.removeChild(effectMC);
            }
            if (effectLoader)
                effectLoader.unloadAndStop();
            effectMC = null;
            effectLoader = null;
        }

        private function handleInternalHit(e:Event):void
        {
            if (armedEffect && !armedEffectHit)
            {
                armedEffectHit = true;
                if (armedEffectLoaded)
                    startEffect();
            }
            ExternalInterface.call("postMessage", {
                type: 'hit',
                state: getState(),
                instanceId: loaderInfo.parameters.instanceId || ''
            }, '*');
        }

        private function handleEnterFrame(e:Event):void
        {
            if (activeAnimationMC.currentFrame == activeAnimationMC.totalFrames)
            {
                activeAnimationMC.removeEventListener(Event.ENTER_FRAME, handleEnterFrame);
                handleAnimationComplete();
            }
        }

        private function handleAnimationComplete():void
        {
            if (isStopLastFrame(currentState))
            {
                activeAnimationMC.stop();
                return;
            }
            else if (isLoopState(currentState))
            {
                return;
            }
            else
            {
                // An attack without a hit marker must not leave its VFX armed for a later action.
                disarmEffect();
                ExternalInterface.call("postMessage", {
                    type: 'animationComplete', 
                    state: currentState,
                    duration: getAnimationDuration(),
                    instanceId: loaderInfo.parameters.instanceId || ''
                }, '*');
                setState(FighterActionType.IDLE);
            }
        }

        private function getAnimationDuration():Number
        {
            return activeAnimationMC.totalFrames / stage.frameRate;
        }

        private function isLoopState(state:String):Boolean
        {
            return [FighterActionType.IDLE].indexOf(state) != -1;
        }

        private function isStopLastFrame(state:String):Boolean
        {
            return [FighterActionType.ABOUT_TO_DIE, FighterActionType.DEAD, FighterActionType.WIN].indexOf(state) != -1;

        }

        public function getState():String
        {
            return currentState;
        }

        private function reportAnimationInfo():void
        {
            trace("report");
        }

        private function getAvailableStates():Array
        {
            // 如果正在加载新动画，返回空数组
            if (isLoading)
            {
                trace("Warning: Animation is still loading");
                return [];
            }

            if (!mc)
                return [];

            var labels:Array = mc.currentLabels;

            // 检查labels是否已经初始化且不为空
            if (!labels || labels.length == 0)
            {
                trace("Warning: mc.currentLabels is not ready yet");
                return [];
            }

            var availableStates:Array = [];
            var labelNames:Array = labels.map(function(item:Object, index:int, array:Array):String
                {
                    return item.name;
                });

            for each (var state:String in FighterActionType.ALL_TYPES)
            {
                if (labelNames.indexOf(state) != -1)
                {
                    availableStates.push(state);
                }
            }

            return availableStates;
        }
    }
}
