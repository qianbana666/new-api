package affiliate

import (
	"github.com/QuantumNous/new-api/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterRoutes 注册邀请返利模块全部路由，由 router/api-router.go 调用一次
func RegisterRoutes(apiRouter *gin.RouterGroup) {
	affiliateRoute := apiRouter.Group("/affiliate")
	{
		selfRoute := affiliateRoute.Group("/")
		selfRoute.Use(middleware.UserAuth())
		{
			selfRoute.GET("/summary", GetSummary)
			selfRoute.GET("/invitees", GetInvitees)
			selfRoute.GET("/rebates", GetRebates)
		}

		adminRoute := affiliateRoute.Group("/admin")
		adminRoute.Use(middleware.AdminAuth())
		{
			adminRoute.GET("/rebates", AdminGetRebates)
			adminRoute.POST("/rebates/approve", AdminApproveRebates)
			adminRoute.POST("/rebates/reject", AdminRejectRebates)
			adminRoute.GET("/invitations", AdminGetInvitations)
		}
	}
}
